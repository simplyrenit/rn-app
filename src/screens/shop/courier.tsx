import { useClaimKinds } from "@/backend/claims";
import { answerEarlyReturn } from "@/backend/shop-bookings";
import { handedToRider, markPacked } from "@/backend/shop-courier";
import { shopBookingQueryKey } from "@/backend/shop-ring";
import { refreshShop } from "@/backend/shop-today";
import { GetHelp } from "@/components/booking/get-help";
import { Notice } from "@/components/booking/parts";
import { Timeline } from "@/components/booking/timeline";
import { useServerNow } from "@/components/booking/use-server-now";
import { ClaimRows } from "@/components/claims/claim-rows";
import { AnswerBlock } from "@/components/shop/answer-block";
import { ReturnSets } from "@/components/capture/moment-sets";
import { RecordCardBody, Records, liftedAction, useRecord } from "@/components/capture/record-card";
import { BarAction, BottomBar, Button, ListRow, Text, TextField } from "@/components/core";
import { CallButton, RiderContact, useGuardedTap } from "@/components/handover/parts";
import { EvidencePhoto, PhotoRow, discardEvidence, uploadEvidence } from "@/components/handover/photo-row";
import { apiError } from "@/lib/api-error";
import { recordWanted } from "@/lib/capture";
import { reportUntilLine } from "@/lib/claims";
import { captured, dayBlock } from "@/lib/day-of";
import { SCREEN_GUTTER, density, radius } from "@/lib/design-tokens";
import { successFeedback } from "@/lib/haptics";
import { dayShort } from "@/lib/booking";
import { BookingShop, shopActionErrorText } from "@/lib/shop-booking";
import { toast } from "@/lib/toast";
import {
  HANDOVER_NOTE,
  OwnerCourier,
  RECEIPT_NOTE,
  arrivingLine,
  bannerTone,
  canPack,
  courierCall,
  courierOf,
  earlyReturnCard,
  courierErrorText,
  courierPayoutLine,
  legSteps,
  packNotice,
  packSteps,
  returnTitle,
  riderCard,
  sealOf,
} from "@/lib/shop-courier";
import { Step, payoutPending, returnCopy } from "@/lib/shop-handover";
import { customerName } from "@/lib/shop-ring";
import { useTheme } from "@/lib/theme";
import { useTypedNavigation } from "@/lib/types";
import React, { useEffect, useRef, useState } from "react";
import { ScrollView, View, ViewStyle } from "react-native";
import { CheckCircleIcon } from "react-native-heroicons/outline";
import { useQueryClient } from "react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// ---- The 2.1 look the shop's day-of screens share (09: handover, courier, return; ENG-434) ----------------------

/**
 * Dev-only seeds a section-09 design fixture passes in `route.params.design` (read under `__DEV__` by the route
 * screens, so a release build never takes one). Each seeds a `useState` initialiser only; `scrollY` scrolls the body
 * for a scroll crop (plan §3.1).
 */
export interface ShopDayDesign {
  /** The customer's code, typed (2094:23133). */
  code?: string;
  /** The seal number, typed (2095:23664). */
  seal?: string;
  /** The rider photo, taken (2095:23805). */
  photos?: EvidencePhoto[];
  /** What the shop tapped on the return (2096:27115). */
  verdict?: "good" | "problem";
  scrollY?: number;
}

/** Props for the body's ScrollView: scrolls to the seeded offset once its content is laid out (as kyc/intro.tsx). */
export function useSeedScroll(y: number | undefined) {
  const ref = useRef<ScrollView>(null);
  const seed = y ? () => requestAnimationFrame(() => ref.current?.scrollTo({ y, animated: false })) : undefined;
  return { ref, onContentSizeChange: seed, onLayout: seed };
}

/** Every 09 body: p8 top, 32 bottom, 24 between blocks, on the gutter. `bottomInset` is added only with no bar below. */
export const bodyStyle = (bottomInset: number): ViewStyle => ({
  paddingHorizontal: SCREEN_GUTTER,
  paddingTop: 8,
  paddingBottom: 32 + bottomInset,
  gap: 24,
});

/** The title block: Bold 20/28 over the meta line, 14/20 at 60%, 4 apart. */
export function BodyTitle({ title, sub }: { title: string; sub: string }) {
  return (
    <View style={{ gap: 4 }}>
      <Text role="screenTitle" accessibilityRole="header">
        {title}
      </Text>
      <Text fontSize="text-sm" lineHeight={20} tone="dim">
        {sub}
      </Text>
    </View>
  );
}

/** A block's heading, Bold 16/24, 12 above its content (the parent's gap). */
export function Heading({ children }: { children: string }) {
  return (
    <Text fontSize="text-md" lineHeight={24} fontWeight="font-bold" accessibilityRole="header">
      {children}
    </Text>
  );
}

/**
 * A step list as the kit Timeline. One child, so a parent's gap does not open between steps; the 20 under the last step
 * is the frames' (each kit step keeps its 20 bottom padding, the last one too: 2094:23133 "Steps" 94 + 40 + 40).
 */
export function Steps({ steps }: { steps: Step[] }) {
  return (
    <View style={{ paddingBottom: 20 }}>
      <Timeline rows={steps.map((step) => ({ label: step.label, when: step.sub ?? "", state: step.state }))} />
    </View>
  );
}

/** "Booking details": the kit single List row, full bleed. */
export function BookingDetailsRow({ number }: { number: string }) {
  const navigation = useTypedNavigation();
  return (
    <View style={{ marginHorizontal: -SCREEN_GUTTER }}>
      <ListRow label="Booking details" onPress={() => navigation.navigate("ShopBooking", { number })} />
    </View>
  );
}

/** 2094:23454 / 2096:27261 "Rental started" / "Returned" card head: the outline check-circle 24 (the layer is named "check", its vector is the 18x18 circle) and the title, Bold 16/24 green. */
export function SuccessHead({ title }: { title: string }) {
  const { color } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <CheckCircleIcon size={24} color={color.success} />
      <Text fontSize="text-md" lineHeight={24} fontWeight="font-bold" tone="success" style={{ flex: 1 }}>
        {title}
      </Text>
    </View>
  );
}

/** The returned card (2096:27261, 27556): successWash, r12, p16, gap 8; the body 14/20 at 70%. */
export function ReturnedCard({ title, body }: { title: string; body: string }) {
  const { color } = useTheme();
  return (
    <View style={{ gap: 8, padding: 16, borderRadius: radius.button, backgroundColor: color.successWash }}>
      <SuccessHead title={title} />
      <Text fontSize="text-sm" lineHeight={20} tone="body">
        {body}
      </Text>
    </View>
  );
}

interface Props {
  booking: BookingShop;
  courier: OwnerCourier;
  receivedAt: number;
  watching: boolean;
  design?: ShopDayDesign;
}

function Banner({ courier }: { courier: OwnerCourier }) {
  const banner = courier.banner;
  if (!banner?.title) return null;
  return (
    <Notice tone={bannerTone(banner)} icon={banner.tone === "info" ? "info" : "warning"} title={banner.title}>
      {banner.body ?? ""}
    </Notice>
  );
}

/**
 * SH-08 for a booking Renit's courier carries (Figma S2, S2b, S2c): record it with the seal, type the seal's number and
 * tap Packed; then, once the desk has named a rider, show the rider the OTP and tap "Handed to rider" with a photo of
 * the bag. No status buttons, no customer address, no codes and no "They did not come": the desk handles the door.
 */
export function CourierPack({ booking, courier, receivedAt, design }: Props) {
  const { color } = useTheme();
  const queryClient = useQueryClient();
  // NonScrollableContainer already lifts the screen above the iOS keyboard and leaves the
  // bottom edge to the screen: the last button clears the home indicator here.
  const insets = useSafeAreaInsets();
  const now = useServerNow(booking.server_time, receivedAt, 30_000);
  const { running, run } = useGuardedTap();
  const { number } = booking;
  const first = booking.customer.first_name;
  const flags = captured(booking, "handover");
  const record = useRecord({
    moment: "handover",
    role: "owner",
    booking,
    receivedAt,
    stake: payoutPending(booking),
    title: `${booking.product.title} · ${first}`,
    other: first,
  });
  const [seal, setSeal] = useState(design?.seal ?? "");
  const [error, setError] = useState<string | null>(null);
  const [photos, setPhotos] = useState<EvidencePhoto[]>(design?.photos ?? []);
  const seed = useSeedScroll(design?.scrollY);
  const key = shopBookingQueryKey(number);

  // Packed needs the record on the server: read the booking again when the shop's own draft is done.
  const mineDone = Boolean(record.draft?.done && !record.draft.awaitingCode);
  useEffect(() => {
    if (mineDone) void queryClient.invalidateQueries(shopBookingQueryKey(number));
  }, [mineDone, queryClient, number]);

  const can = (action: string) => booking.can.includes(action);
  const live = booking.stage === "ready" && !booking.exit;
  const recorded = flags.mine || Boolean(record.draft?.sealed);
  const packing = live && !courier.seal;
  const rider = live ? riderCard(courier) : null;
  const payout = courierPayoutLine(booking);
  const packDisabled = running !== null || !flags.mine || !canPack(booking.can, seal);
  const handDisabled = running !== null || photos.length === 0 || !can("handed_to_rider");

  const fail = (failure: ReturnType<typeof apiError>) => {
    setError(courierErrorText(failure));
    // The booking may have moved on: its state on the server is the truth.
    if (failure && failure.status > 0) void queryClient.invalidateQueries(key);
  };

  const packed = () =>
    run("packed", async () => {
      setError(null);
      try {
        queryClient.setQueryData(key, await markPacked(number, sealOf(seal)));
        refreshShop(queryClient);
        successFeedback();
      } catch (e) {
        fail(apiError(e));
      }
    });

  const handed = () =>
    run("handed", async () => {
      setError(null);
      try {
        const [photo] = await uploadEvidence(photos.slice(-1), `${number}-rider`);
        queryClient.setQueryData(key, await handedToRider(number, photo));
        // The photo is on Renit's bucket now: its copy on the phone has done its work.
        discardEvidence(photos);
        setPhotos([]);
        refreshShop(queryClient);
        successFeedback();
      } catch (e) {
        // A photo that did not upload reads as no connection, which is what it usually is.
        fail(apiError(e));
      }
    });

  // NEW · sticky bar (2095:23664 "Packed", 23805 "Handed to rider"). The shop's own record's button takes it while it
  // has one, and Packed or "Handed to rider" then stays in the body (plan §1.4).
  const lifted = liftedAction(record);
  const bar: BarAction | null =
    lifted ??
    (packing
      ? { label: "Packed", onPress: () => void packed(), loading: running === "packed", disabled: packDisabled }
      : rider
        ? { label: "Handed to rider", onPress: () => void handed(), loading: running === "handed", disabled: handDisabled }
        : null);

  return (
    <>
      <ScrollView
        {...seed}
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={bodyStyle(bar ? 0 : insets.bottom)}
      >
        <BodyTitle
          title={packing ? "Pack it for the courier" : rider ? "Rider at your shop" : "Courier handover"}
          sub={[booking.product.title, number, customerName(booking.customer)].join(" · ")}
        />

        {booking.exit ? <Notice icon="info">This booking has ended. Open it to see what happened.</Notice> : null}
        <Banner courier={courier} />

        {packing && courier.pack_by ? (
          <Notice tone="brand" icon="info">
            {packNotice(courier, booking.window, now)}
          </Notice>
        ) : null}

        {packing ? (
          <View style={{ gap: 12 }}>
            <Heading>Pack it</Heading>
            <Steps steps={packSteps(courier, recorded, seal)} />
          </View>
        ) : null}

        {/* The shop's record, with the seal as its last shot: Packed waits for it, and so does the payout. */}
        <RecordCardBody record={record} lift />

        {packing ? (
          // 2095:23664: the kit Form field with its own label and helper; no block heading around it.
          <View style={{ gap: 12 }}>
            {/* The frame's field ends at its helper (116 high), so the kit's form gap under it is cancelled. */}
            <View style={{ marginBottom: -density.fieldGap }}>
              <TextField
                label="Seal number"
                value={seal}
                onChangeText={(text) => (setSeal(text), setError(null))}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={24}
                editable={running === null}
                placeholder="R-1042"
                accessibilityLabel="Seal number"
                hint="The number printed on the seal. The customer checks it when the bag arrives."
              />
            </View>
            {recorded && !flags.mine ? (
              <Text fontSize="text-sm" lineHeight={20} tone="body">
                Packed opens once your record has uploaded.
              </Text>
            ) : null}
            {error ? (
              <Text fontSize="text-sm" lineHeight={20} tone="danger" accessibilityRole="alert">
                {error}
              </Text>
            ) : null}
            {lifted ? (
              <Button onPress={() => void packed()} loading={running === "packed"} disabled={packDisabled}>
                Packed
              </Button>
            ) : null}
          </View>
        ) : null}

        {rider ? (
          <View style={{ gap: 12 }}>
            <Heading>{rider.title}</Heading>
            {rider.vehicle ? (
              <Text fontSize="text-sm" lineHeight={20} tone="body">
                {rider.vehicle}
              </Text>
            ) : null}
            {rider.otp ? (
              // 2095:23805 "OTP": surfaceMuted, r12, p16, gap 4, centred; the digits Bold 20/28, 6 apart.
              <View style={{ gap: 4, alignItems: "center", padding: 16, borderRadius: radius.button, backgroundColor: color.surfaceMuted }}>
                <Text fontSize="text-sm" lineHeight={20} tone="body">
                  Show the rider this OTP
                </Text>
                <Text
                  fontSize="text-lg"
                  lineHeight={28}
                  fontWeight="font-bold"
                  selectable
                  accessibilityLabel={`OTP ${rider.otp.split("").join(" ")}`}
                  style={{ letterSpacing: 6, fontVariant: ["tabular-nums"] }}
                >
                  {rider.otp}
                </Text>
              </View>
            ) : null}
            <Text fontSize="text-sm" lineHeight={20} tone="body">
              {HANDOVER_NOTE}
            </Text>
            <PhotoRow
              photos={photos}
              // One photo is what the step takes: a new one replaces the last, whose file is cleared.
              onChange={(next) => {
                discardEvidence(photos.filter((old) => !next.slice(-1).some((kept) => kept.uri === old.uri)));
                setPhotos(next.slice(-1));
                setError(null);
              }}
              addLabel={photos.length > 0 ? "Take it again" : "Photo of the bag at the bike"}
              disabled={running !== null}
              max={1}
              layout="r5"
            />
            {!courier.seal ? (
              // The desk may name the rider before Packed; the bag goes only once it is sealed.
              <Text fontSize="text-sm" lineHeight={20} tone="body">
                Tap Packed first: the rider takes it only once it is sealed.
              </Text>
            ) : null}
            {error && !packing ? (
              <Text fontSize="text-sm" lineHeight={20} tone="danger" accessibilityRole="alert">
                {error}
              </Text>
            ) : null}
            {lifted ? (
              <Button onPress={() => void handed()} loading={running === "handed"} disabled={handDisabled}>
                Handed to rider
              </Button>
            ) : null}
          </View>
        ) : null}

        <View style={{ gap: 12 }}>
          <Heading>Courier</Heading>
          <Steps steps={legSteps(courier, "out")} />
        </View>

        {payout ? (
          <Text fontSize="text-sm" lineHeight={20} tone="body">
            {payout}
          </Text>
        ) : null}

        {live ? <RiderContact rider={courier.rider} /> : null}
        {live ? <CallButton copy={courierCall(dayBlock(booking))} /> : null}

        <GetHelp booking={booking} layout="list" padded />
        <BookingDetailsRow number={number} />
      </ScrollView>
      {bar ? <BottomBar primary={bar} /> : null}
    </>
  );
}

/**
 * ENG-442: the customer asked for an early courier return. Accept and Renit books the rider (Return now at once);
 * decline, or let the time run out, and it comes back on the last day. Shown here and on the booking screen.
 */
export function EarlyReturnCard({ booking, receivedAt }: { booking: BookingShop; receivedAt: number }) {
  const queryClient = useQueryClient();
  // Ticks, so the buttons go when the shop's time runs out with the screen open.
  const now = useServerNow(booking.server_time, receivedAt, 30_000);
  const [answering, setAnswering] = useState<"accept" | "decline" | null>(null);
  const busy = useRef(false);
  const courier = courierOf(booking);
  const card = courier ? earlyReturnCard(courier, booking.can, booking.product.title, now) : null;
  if (!courier || !card) return null;

  const answer = async (accept: boolean) => {
    if (busy.current) return;
    busy.current = true;
    setAnswering(accept ? "accept" : "decline");
    try {
      queryClient.setQueryData(shopBookingQueryKey(booking.number), await answerEarlyReturn(booking.number, accept));
      refreshShop(queryClient);
      if (accept) toast.success("Accepted", { message: "Renit books the rider." });
      else toast.success("Declined", { message: `It comes back ${dayShort(courier.return.earliest)}.` });
    } catch (error) {
      const failure = apiError(error);
      if (failure?.code === "window_gone") toast.error("That time has gone", { message: "The customer picks another." });
      else toast.error("We couldn't send your answer", { message: shopActionErrorText(failure) });
      // Ended meanwhile (the time ran out, the customer picked another): read it again.
      if (failure && failure.status > 0) void queryClient.invalidateQueries(shopBookingQueryKey(booking.number));
    } finally {
      busy.current = false;
      setAnswering(null);
    }
  };

  // 2171:31232: no card, Decline left of Accept, compact, as the booking's own request block (2093:21659).
  return <AnswerBlock title={card.title} body={card.body} answering={answering} onAnswer={(accept) => void answer(accept)} />;
}

/**
 * SH-10 for a booking Renit's courier carries: "Item arriving {window}" from the server, the return leg's steps, the
 * owner's own record of the item as it comes back (Borzo's return ends the rental by itself, ENG-416), both sets side by side, and
 * "Report a problem" once it is back. There is no code: the shop and the customer never meet.
 */
export function CourierReturn({ booking, courier, receivedAt, watching, design }: Props) {
  // The container leaves the bottom edge to the screen: clear the home indicator.
  const insets = useSafeAreaInsets();
  const now = useServerNow(booking.server_time, receivedAt, 60_000);
  const { number } = booking;
  const first = booking.customer.first_name;
  const flags = captured(booking, "return");
  const names = { title: `${booking.product.title} · ${first}`, other: first };
  const record = useRecord({ moment: "return", role: "owner", booking, receivedAt, ...names });
  const kinds = useClaimKinds(booking.claims);
  const copy = returnCopy(booking, now, kinds);
  const out = booking.stage === "out" && !booking.exit;
  // While the shop is asked for an early return (ENG-442), its card says what happens: not "the customer picks".
  const asked = earlyReturnCard(courier, booking.can, booking.product.title, now) !== null;
  // A last-day window already picked still shows: the shop decides whether to move it.
  const arriving = out && (!asked || courier.return.window) ? arrivingLine(courier) : null;
  // The rider is on the way or has come: the record is what the shop does next. Borzo's return may end
  // the rental before that record (ENG-416), so it is still asked for once returned.
  const back = out || (booking.stage === "returned" && !booking.exit);
  const receiving = back && !flags.mine && ["rider_assigned", "picked_up", "at_shop"].includes(courier.return.state);
  // NEW · sticky bar (2096:27377, 27556, 2171:31305): the shop's own return record's button.
  const bar = liftedAction(record);
  const seed = useSeedScroll(design?.scrollY);

  return (
    <>
      <ScrollView
        {...seed}
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={bodyStyle(bar ? 0 : insets.bottom)}
      >
        <BodyTitle
          title={out ? returnTitle(courier) : copy.title}
          sub={[booking.product.title, number, customerName(booking.customer)].join(" · ")}
        />

        {booking.exit ? <Notice icon="info">This booking has ended. Open it to see what happened.</Notice> : null}
        <Banner courier={courier} />
        <EarlyReturnCard booking={booking} receivedAt={receivedAt} />

        {arriving ? (
          <Notice tone="brand" icon="info">
            {arriving}
          </Notice>
        ) : null}

        {copy.returned ? (
          <ReturnedCard title={copy.returned.title} body={copy.returned.body} />
        ) : (
          <View style={{ gap: 12 }}>
            <Heading>Return</Heading>
            <Steps steps={legSteps(courier, "return")} />
          </View>
        )}

        {receiving ? (
          <Notice icon="info">
            {/* The number the customer typed when sealing the return: what the shop checks at the counter. */}
            {courier.return.seal ? `${RECEIPT_NOTE} The seal should read ${courier.return.seal}.` : RECEIPT_NOTE}
          </Notice>
        ) : null}
        {out ? <RiderContact rider={courier.rider} /> : null}

        {/* A handover record that was never made or finished: the payout still waits for it. */}
        <Records role="owner" moments={["handover"]} booking={booking} receivedAt={receivedAt} stake={payoutPending(booking)} {...names} />
        <RecordCardBody record={record} lift />

        <ReturnSets
          number={number}
          side="owner"
          otherName={first}
          handoverDay={copy.handoverDay}
          returnDay={copy.returnDay}
          poll={watching && recordWanted("return", booking) && !(flags.mine && flags.theirs)}
          variant="shop"
        />

        {booking.stage === "returned" && booking.can.includes("report_problem") ? (
          <ReportProblemRow number={number} sub={reportUntilLine(booking.report_problem_until, now)} />
        ) : null}

        <ClaimRows ids={booking.claims} role="owner" />

        {out ? <CallButton copy={courierCall(dayBlock(booking))} /> : null}

        <GetHelp booking={booking} layout="list" padded />
        <BookingDetailsRow number={number} />
      </ScrollView>
      {bar ? <BottomBar primary={bar} /> : null}
    </>
  );
}

/** SH-11's way in, once the item is back: the kit two-line List row (2096:27261), full bleed. */
export function ReportProblemRow({ number, sub }: { number: string; sub: string | null }) {
  const navigation = useTypedNavigation();
  const line = sub ?? "Something damaged or missing, with photos and an amount.";
  return (
    <View style={{ marginHorizontal: -SCREEN_GUTTER }}>
      <ListRow
        label="Report a problem"
        subLabel={line}
        subLines={2}
        // 2096:27261 "List row · Report a problem": 390×70, p12/24, hugging its text like the Get help row under it.
        padded
        accessibilityLabel={`Report a problem. ${line}`}
        onPress={() => navigation.navigate("ShopReportProblem", { number })}
      />
    </View>
  );
}
