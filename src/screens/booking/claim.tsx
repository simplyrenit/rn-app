import { bookingQueryKey, fetchBooking } from "@/backend/bookings";
import { ClaimRead, claimQueryKey, fetchClaim, replyToClaim, useClaim } from "@/backend/claims";
import { GetHelp } from "@/components/booking/get-help";
import { BookingLoadError, BookingLoading, Notice, Panel } from "@/components/booking/parts";
import { useAppActive } from "@/components/booking/use-app-active";
import { PaymentsList } from "@/components/booking/payments-list";
import { useServerNow } from "@/components/booking/use-server-now";
import { EvidenceStrip } from "@/components/claims/evidence";
import { BottomBar, Button, SubpageHeader, Text, TextField } from "@/components/core";
import { ConfirmSheet } from "@/components/core/confirm-sheet";
import { NonScrollableContainer } from "@/components/core/non-scrollable-container";
import { EvidencePhoto, PhotoRow, discardEvidence, uploadPhotos } from "@/components/handover/photo-row";
import { useGuardedTap } from "@/components/handover/parts";
import { apiError } from "@/lib/api-error";
import { BookingCustomer, SLOW_POLL_MS, momentLabel } from "@/lib/booking";
import {
  Claim,
  againstMe,
  amountLines,
  claimBookingLine,
  deadlineLabel,
  effectRows,
  chainEnd,
  faultReturnLine,
  faultReturnTarget,
  kindLabel,
  otherName,
  raisedByLine,
  replyAlreadyIn,
  replyErrorText,
  replyHold,
  ReplyView,
  replyView,
  sideOf,
  statusBanner,
} from "@/lib/claims";
import { SCREEN_GUTTER, density } from "@/lib/design-tokens";
import { failedPhotosText, forgetAddresses, refusedFiles, urlsOf } from "@/lib/evidence";
import { useTheme } from "@/lib/theme";
import { toast } from "@/lib/toast";
import { RouteProps, useTypedNavigation } from "@/lib/types";
import { BottomSheetModal } from "@gorhom/bottom-sheet";
import { useIsFocused, useRoute } from "@react-navigation/native";
import React, { useEffect, useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import { CheckCircleIcon, ClockIcon } from "react-native-heroicons/outline";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery, useQueryClient } from "react-query";

/** The longest reply sent. The server may be stricter and then says so in its own words. */
const MAX_REPLY = 1000;

/** Dev only (ENG-434, the route-param seed): a design fixture's reply draft and scroll offset (2097:28706, crops). */
interface Design {
  reply?: string;
  photos?: EvidencePhoto[];
  scrollY?: number;
  /** ENG-432: present the reply's confirm sheet once it is measured (07 2089:34117). */
  confirm?: true;
}

/** The weight of a claim's headings, amounts and effect rows: 09 (the shop) draws them Bold, 07 (the customer) SemiBold. */
const headWeight = (owner: boolean) => (owner ? "font-bold" : "font-semibold");

/**
 * A titled block: the heading, then what is under it. The shop's side (09 2097:28652) draws it bare, 8 between, under a
 * Bold heading. The customer's side (07 2089:33797 / 33929 / 33989) draws a white card with a 1pt `line` edge, 16 inside,
 * 8 between, under a SemiBold heading; its reply form (33857) is bare, 8 between (`bare`).
 */
function Section({
  title,
  owner,
  gap = 8,
  bare = false,
  children,
}: {
  title: string;
  owner: boolean;
  gap?: number;
  bare?: boolean;
  children: React.ReactNode;
}) {
  const heading = (
    <Text fontSize="text-md" fontWeight={headWeight(owner)} accessibilityRole="header">
      {title}
    </Text>
  );
  if (owner || bare) {
    return (
      <View style={{ gap }}>
        {heading}
        {children}
      </View>
    );
  }
  return (
    <Panel style={{ padding: 16, gap: 8 }}>
      {heading}
      {children}
    </Panel>
  );
}

/**
 * The one reply, by the side the claim is against, the customer or the shop (N12: "the customer sees the claim
 * and the evidence and can reply once"; an owner who is not a merchant has no dashboard, so the phone replies for
 * both). The form shows only while the server says the caller may reply
 * and the deadline, counted against the server's clock, has not passed. Sending is
 * asked about first, because there is no second try, and is held while it goes. If
 * the answer never comes, the claim is read again: a reply that is there means it
 * got through, so the person is never invited to send it twice.
 */
function useReplyForm({
  claim,
  due,
  now,
  open,
  owner,
  seed,
}: {
  claim: Claim;
  due: string;
  now: Date;
  /** The reply view is the form: only then are the body, the bar and the sheet drawn. */
  open: boolean;
  owner: boolean;
  seed?: Design;
}): { body: React.ReactNode; bar: React.ReactNode; sheet: React.ReactNode } | null {
  const queryClient = useQueryClient();
  const confirm = useRef<BottomSheetModal>(null);
  const { running, run } = useGuardedTap();
  const [text, setText] = useState(seed?.reply ?? "");
  const [photos, setPhotos] = useState<EvidencePhoto[]>(seed?.photos ?? []);
  const [error, setError] = useState<string | null>(null);
  const sending = running !== null;
  const hold = replyHold(text);

  const sent = (made: ClaimRead, uploaded: EvidencePhoto[]) => {
    discardEvidence(uploaded);
    setPhotos([]);
    setText("");
    queryClient.setQueryData(claimQueryKey(claim.id), made);
    toast.success("Reply sent", { message: "Renit decides from both sides." });
  };

  const send = () =>
    run("reply", async () => {
      setError(null);
      const up = await uploadPhotos(photos, `claim-${claim.id}-reply`);
      setPhotos(up.photos);
      if (up.failed > 0) {
        setError(failedPhotosText(up.failed, up.photos.length));
        return;
      }
      try {
        sent(await replyToClaim(claim.id, text, urlsOf(up.photos) ?? []), up.photos);
      } catch (failure) {
        const refused = apiError(failure);
        if (refused && refused.status > 0) {
          setError(replyErrorText(refused));
          // A file the server did not take (not on Renit's storage, too large) is uploaded afresh at the next press.
          if (refusedFiles(refused, "evidence")) setPhotos(forgetAddresses(up.photos));
          // The claim moved on (a reply is already in, it was decided, the time ran out): show it as it is.
          if (replyAlreadyIn(refused) || refused.code === "reply_late") void queryClient.invalidateQueries(claimQueryKey(claim.id));
          return;
        }
        // No answer at all: did it get through? A reply is for once, so ask before another send is allowed.
        try {
          const now = await fetchClaim(claim.id);
          if (now.claim.reply) sent(now, up.photos);
          else setError("Your reply did not go through. Check your connection and try again.");
        } catch {
          setError("We could not tell whether your reply went through. Check this claim again in a moment before you send it again.");
        }
      }
    });

  if (!open) return null;
  return {
    // 09 2097:28706: the heading, the line, the box and the photos 12 apart; 07 2089:33857: bare, 8 apart.
    body: (
      <Section title="Reply to this claim" owner={owner} gap={owner ? 12 : 8} bare>
        <Text fontSize="text-sm" tone="body">
          {`You can reply once, by ${deadlineLabel(due, now)}. Say what happened and add photos if you have them.`}
        </Text>
        <View style={{ marginBottom: -density.fieldGap }}>
          <TextField
            value={text}
            onChangeText={setText}
            multiline
            maxLength={MAX_REPLY}
            editable={!sending}
            placeholder="For example: the remote was in the bag's side pocket."
            accessibilityLabel="Your reply"
            // The frame's box: 110 high, 12 above and below its 24pt lines.
            style={{ minHeight: 110, paddingTop: 12, paddingBottom: 12, lineHeight: 24 }}
          />
        </View>
        <PhotoRow
          photos={photos}
          onChange={setPhotos}
          addLabel={photos.length > 0 ? "Add another photo" : "Add a photo"}
          disabled={sending}
          // 09 2097:28706 draws R5; the customer's 07 side keeps the default row.
          layout={owner ? "r5" : "row"}
        />
        {/* The bar is the kit's one button, so what holds or refused it is said at the end of the form. */}
        {error ? (
          <Text fontSize="text-sm" tone="danger" accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
        {hold ? (
          <Text fontSize="text-xs" tone="dim">
            {hold}
          </Text>
        ) : null}
      </Section>
    ),
    bar: (
      <BottomBar
        primary={{ label: "Send reply", onPress: () => confirm.current?.present(), loading: sending, disabled: sending || hold !== null }}
      />
    ),
    sheet: (
      <ConfirmSheet
        ref={confirm}
        // The report-confirm sheets draw the kit Sheet footer (07 2089:34117).
        footer="sheet"
        title="Send your reply?"
        body="You can reply only once. Renit reads it, and the photos, when it decides. You can't change it afterwards."
        confirmLabel="Send reply"
        loading={sending}
        onReady={() => {
          // Dev only: 34117 opens the sheet once its height is measured, so it opens at that height.
          if (seed?.confirm) confirm.current?.present();
        }}
        onConfirm={() => {
          confirm.current?.dismiss();
          void send();
        }}
      />
    ),
  };
}

function ClaimBody({ read, receivedAt, design }: { read: ClaimRead; receivedAt: number; design?: Design }) {
  const navigation = useTypedNavigation();
  const { color } = useTheme();
  const insets = useSafeAreaInsets();
  // Every deadline is counted against the claim's own `server_time`.
  const now = useServerNow(read.serverTime, receivedAt, 30_000);
  const { claim } = read;
  // Which side the person is on: the claim says (`my_side`). Without it the side is not guessed: the claim is read in the
  // third person, with no reply form and no way to the booking (`sideOf`).
  const role = sideOf(claim);
  const banner = statusBanner(claim, role, now);
  const reply: ReplyView = role ? replyView(claim, role, now, Boolean(read.serverTime)) : claim.reply ? { kind: "sent", reply: claim.reply } : { kind: "none" };
  const rows = effectRows(claim);
  const amounts = amountLines(claim);
  const other = role ? otherName(claim, role) : "the other side";
  // What a refund did and where it went (N16): the customer's payments list says so, with the days to expect.
  const refunded = role === "customer" && claim.effects.some((e) => e.kind === "refund");
  const bookingNumber = claim.booking.number;
  // Only the customer's own read of the booking: the shop's booking is another endpoint, and the shop sees no payments list here.
  // A fault report is also read against it, to know whether the item is still out.
  const booking = useQuery(bookingQueryKey(bookingNumber), () => fetchBooking(bookingNumber), {
    enabled: refunded || (role === "customer" && claim.kind === "fault"),
    staleTime: 0,
    retry: 1,
  });
  // A fault report sends the item back first. On a rental that was extended the claim's own booking is closed once its
  // extension has started, so the chain is read to its last live booking, and the line points at that return (T-33).
  const first = booking.data;
  // The claim names the bookings that took the item on (`extensions`) and its `return_by` follows them: one read, of the
  // last. An answer without the field is walked through the bookings, one call a link, as before.
  const named = claim.extensions;
  const chainKey = named ? named.join(",") : first?.extensions.join(",") ?? "";
  const chain = useQuery(
    [...bookingQueryKey(bookingNumber), "chain", named ? "claim" : "bookings", chainKey],
    () => (named && named.length > 0 ? fetchBooking(named[named.length - 1]) : chainEnd(first as BookingCustomer, fetchBooking)),
    {
      enabled: role === "customer" && claim.kind === "fault" && chainKey !== "" && (Boolean(named) || Boolean(first)),
      staleTime: 0,
      retry: 1,
    }
  );
  // A report on items of a basket never sends the item back first: the rental goes on (cart D45).
  const returnLine =
    role === "customer" && claim.lines.length === 0 ? faultReturnLine(claim, faultReturnTarget(claim, first, chain.data), now) : null;
  const raised = claim.created_at ? momentLabel(claim.created_at, now) : "";
  // The shop's side is 09's look (2097:28652 / 28706 / 28775); the customer's side is 07's (`headWeight`, `Section bare`,
  // `EvidenceStrip size`).
  const owner = role === "owner";
  // Called on every render, before anything returns, so the form's state and its one-send guard stay put.
  const form = useReplyForm({
    claim,
    due: reply.kind === "form" ? reply.due : "",
    now,
    open: reply.kind === "form",
    owner,
    seed: design,
  });
  const scrollRef = useRef<ScrollView>(null);
  // Dev seed, on the next frame and again on layout: the bar mounts after the first layout (kyc/intro.tsx).
  const seedScroll = design?.scrollY
    ? () => requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: design.scrollY, animated: false }))
    : undefined;

  return (
    <>
      <ScrollView
        ref={scrollRef}
        onContentSizeChange={seedScroll}
        onLayout={seedScroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        // Body 8 above and 32 below (both 07 and 09); the bar, when there is one, carries the home inset.
        contentContainerStyle={{
          paddingHorizontal: SCREEN_GUTTER,
          paddingTop: 8,
          paddingBottom: 32 + (form ? 0 : insets.bottom),
          // 09 2097:28652: 24 between; 07 2089:33797: 16.
          gap: owner ? 24 : 16,
        }}
      >
        <View style={{ gap: 4 }}>
          <Text role="screenTitle" accessibilityRole="header">
            {kindLabel(claim.kind)}
          </Text>
          <Text fontSize="text-sm" tone="dim">
            {claimBookingLine(claim)}
          </Text>
        </View>

        <View
          accessible
          accessibilityLabel={banner.sub ? `${banner.title}. ${banner.sub}` : banner.title}
          style={{
            flexDirection: "row",
            // 07 and 09 agree: 16 inside a 1pt edge, 12 between, r12.
            gap: 12,
            padding: 16,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: banner.tone === "brand" ? color.brandPanelLine : color.line,
            backgroundColor: banner.tone === "brand" ? color.brandPanel : color.surfaceMuted,
          }}
        >
          {claim.status === "open" ? (
            <ClockIcon size={24} color={color.brandText} />
          ) : (
            // 09 2097:28775 and 07 2089:33989 both draw the circled check (09's layer is named "check", its vector is the 18x18 circle).
            <CheckCircleIcon size={24} color={color.textBody} />
          )}
          <View style={{ flex: 1, gap: owner ? 4 : 2 }}>
            <Text fontSize="text-md" fontWeight={headWeight(owner)}>
              {banner.title}
            </Text>
            {banner.sub ? (
              <Text fontSize="text-sm" tone="body">
                {banner.sub}
              </Text>
            ) : null}
          </View>
        </View>

        <Section title="What was reported" owner={owner}>
          <Text fontSize="text-sm" tone="body">
            {[raisedByLine(claim, role), raised ? `Sent ${raised}.` : null].filter(Boolean).join(" ")}
          </Text>
          {claim.statement ? <Text fontSize="text-md">{claim.statement}</Text> : null}
          {amounts.map((line) => (
            <Text key={line} fontSize="text-md" fontWeight={headWeight(owner)}>
              {line}
            </Text>
          ))}
          {/* 09 draws the evidence at 72, 07 at 64. */}
          <EvidenceStrip urls={claim.evidence} label="Photo" size={owner ? undefined : 64} />
        </Section>

        {returnLine ? (
          // 07 2089:33797 draws the warning glyph.
          <Notice tone="warning">{returnLine}</Notice>
        ) : null}

        {reply.kind === "sent" ? (
          <Section
            title={role === null ? "The reply" : againstMe(claim, role) ? "Your reply" : `${other[0].toUpperCase()}${other.slice(1)}'s reply`}
            owner={owner}
          >
            <Text fontSize="text-md">{reply.reply.text}</Text>
            {reply.reply.at ? (
              <Text fontSize="text-xs" tone="dim">
                {`Sent ${momentLabel(reply.reply.at, now)}`}
              </Text>
            ) : null}
            <EvidenceStrip urls={reply.reply.evidence} label="Reply photo" size={owner ? undefined : 64} />
          </Section>
        ) : form ? (
          form.body
        ) : reply.kind === "late" ? (
          <Notice tone="warning" icon="clock">
            {`The time to reply has passed (${deadlineLabel(reply.due, now)}). Renit decides from what it has.`}
          </Notice>
        ) : reply.kind === "waiting" ? (
          <Text fontSize="text-sm" tone="body">
            {`${other[0].toUpperCase()}${other.slice(1)} can reply once, until ${deadlineLabel(reply.due, now)}.`}
          </Text>
        ) : reply.kind === "none_sent" ? (
          <Text fontSize="text-sm" tone="body">
            No reply was sent.
          </Text>
        ) : null}

        {claim.status === "decided" || claim.decision_note ? (
          <Section title={claim.status === "decided" ? "What Renit decided" : "From Renit"} owner={owner}>
            {claim.decision_note ? <Text fontSize="text-md">{claim.decision_note}</Text> : null}
            {rows.length > 0 ? (
              // The rows are the section's own children, 8 apart (07 2089:33989; 09 2097:28775 draws one row).
              <View style={{ gap: 8 }}>
                {rows.map((row, index) => (
                  <View
                    key={row.key}
                    accessible
                    accessibilityLabel={`${row.label}. ${row.title}${row.amount ? `. ${row.amount}` : ""}`}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      // 09 2097:28775's effect row: 8 above and below, 16 to the amount (07 2089:33989: 12).
                      gap: owner ? 16 : 12,
                      paddingVertical: 8,
                      borderTopWidth: index === 0 ? 0 : 1,
                      borderTopColor: color.line,
                    }}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text fontSize="text-md" fontWeight={headWeight(owner)}>
                        {row.title}
                      </Text>
                      <Text fontSize="text-sm" tone="body">
                        {row.label}
                      </Text>
                    </View>
                    {row.amount ? (
                      <Text fontSize="text-md" fontWeight={headWeight(owner)}>
                        {row.amount}
                      </Text>
                    ) : null}
                  </View>
                ))}
              </View>
            ) : null}
            {claim.decided_at ? (
              <Text fontSize="text-xs" tone="dim">
                {`Decided ${momentLabel(claim.decided_at, now)}`}
              </Text>
            ) : null}
          </Section>
        ) : null}

        {refunded && booking.data ? <PaymentsList booking={booking.data} /> : null}

        {/* The claim has the booking's number; the booking's `can` offers `get_help` to either party, so the row is offered here.
            07 and 09 both draw it as the kit List row. */}
        {/* 09 (2097:28652 / 28706 / 28775) hugs the row to its text, 390x70; 07 (2089:33797) keeps the 72. */}
        <GetHelp booking={{ number: bookingNumber, can: ["get_help"] }} layout="list" padded={owner} />

        {role ? (
          // The kit Secondary at 44, as 07 and 09 both draw it.
          <Button
            variant="outline"
            size="compact"
            onPress={() => navigation.navigate(role === "customer" ? "Booking" : "ShopBooking", { number: bookingNumber })}
          >
            Open the booking
          </Button>
        ) : null}
      </ScrollView>
      {form?.bar}
      {form?.sheet}
    </>
  );
}

/**
 * One claim, for either side of the booking (ENG-252, ENG-253): who raised it, what
 * was said and shown, the amount, the deadline, the reply and what was decided and
 * did to the money. It is read again each time the screen or the app comes to the
 * front, and every 15 seconds while it is still open, so a decision shows by itself.
 * The side the person is on comes from the claim's own `my_side`.
 */
export default function ClaimScreen() {
  const { params } = useRoute<RouteProps<"Claim">>();
  const { id } = params;
  // Release builds constant-fold `__DEV__`, so the seed is never read there.
  const design = __DEV__ ? (params as { design?: Design }).design : undefined;
  const focused = useIsFocused();
  const active = useAppActive();
  const watching = focused && active;
  const query = useClaim(id);
  const { refetch } = query;
  const queryClient = useQueryClient();
  const open = query.data?.claim.status === "open";
  const number = query.data?.claim.booking.number;

  useEffect(() => {
    if (watching) void refetch();
  }, [watching, refetch]);

  useEffect(() => {
    if (!watching || !open) return;
    const timer = setInterval(() => void refetch(), SLOW_POLL_MS);
    return () => clearInterval(timer);
  }, [watching, open, refetch]);

  // A decision moves the booking too (a refund, a claim that no longer holds it): its screens read it afresh.
  const status = query.data?.claim.status;
  useEffect(() => {
    if (number && status === "decided") void queryClient.invalidateQueries(bookingQueryKey(number));
  }, [number, status, queryClient]);

  return (
    <NonScrollableContainer>
      <SubpageHeader title="Claim" />
      {query.data ? (
        <ClaimBody read={query.data} receivedAt={query.dataUpdatedAt} design={design} />
      ) : query.isError ? (
        <BookingLoadError error={query.error} what="this claim" onRetry={() => void refetch()} />
      ) : (
        <BookingLoading label="Loading the claim" />
      )}
    </NonScrollableContainer>
  );
}
