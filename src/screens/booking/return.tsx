import { bookingQueryKey, useBooking } from "@/backend/bookings";
import { returnItem } from "@/backend/handover";
import { GetHelp } from "@/components/booking/get-help";
import { ItemList } from "@/components/booking/items";
import { BookingLoadError, BookingLoading, Notice, TextButton } from "@/components/booking/parts";
import { Timeline } from "@/components/booking/timeline";
import { useAppActive } from "@/components/booking/use-app-active";
import { useServerNow } from "@/components/booking/use-server-now";
import { CODE_LENGTH, CodeInput } from "@/components/capture/code";
import { MomentSets } from "@/components/capture/moment-sets";
import { RecordCardBody, Records, liftedAction, useRecord } from "@/components/capture/record-card";
import { BarAction, BottomBar, Button, ListRow, SubpageHeader, Text } from "@/components/core";
import { NonScrollableContainer } from "@/components/core/non-scrollable-container";
import { useGuardedTap } from "@/components/handover/parts";
import { RiderRow } from "@/components/handover/rider-row";
import { apiError } from "@/lib/api-error";
import { returnNoticeLine } from "@/lib/billing";
import { BookingCustomer, SLOW_POLL_MS, todayIst } from "@/lib/booking";
import { basketReturnNote, isBasket, itemsText, liveLines } from "@/lib/booking-lines";
import { otherSetOffered, recordWanted } from "@/lib/capture";
import {
  bannerTone,
  captured,
  codeErrorText,
  courierRows,
  codeIsClosed,
  earlyRequestCopy,
  ownerAbsentAt,
  ownerAbsentKey,
  ownerAbsentNote,
  returnSteps,
  returnedCopy,
} from "@/lib/day-of";
import { COURIER, byRenit, riderContact } from "@/lib/delivery";
import { SCREEN_GUTTER, radius } from "@/lib/design-tokens";
import { successFeedback } from "@/lib/haptics";
import { useTheme } from "@/lib/theme";
import { RouteProps, useTypedNavigation } from "@/lib/types";
import { useIsFocused, useRoute } from "@react-navigation/native";
import React, { useEffect, useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQueryClient } from "react-query";

/** Dev only (a design fixture's `design`): 31397's refused code, and a scroll offset for the crops. */
type Seed = { codeError?: string; scrollY?: number };

function Return({ booking, receivedAt, watching }: { booking: BookingCustomer; receivedAt: number; watching: boolean }) {
  const navigation = useTypedNavigation();
  const { color } = useTheme();
  // Release builds constant-fold `__DEV__`, so the seed is never read there.
  const route = useRoute();
  const design = __DEV__ ? (route.params as { design?: Seed } | undefined)?.design : undefined;
  const scrollRef = useRef<ScrollView>(null);
  const queryClient = useQueryClient();
  const insets = useSafeAreaInsets();
  const now = useServerNow(booking.server_time, receivedAt);
  const { running, run } = useGuardedTap();
  const { number } = booking;
  const [code, setCode] = useState("");
  const [round, setRound] = useState(0);
  const [error, setError] = useState<string | null>(design?.codeError ?? null);
  const [closed, setClosed] = useState(false);
  const notice = returnNoticeLine(booking.money, todayIst(now), booking.last_day);

  // The customer's return record, and the shop's if this phone recorded it: one rule
  // (`recordState`). Both stay open after the code, while the booking is `returned`.
  const names = { title: `${booking.product.title} · ${booking.shop.name}`, other: "the shop" };
  const record = useRecord({ moment: "return", role: "customer", booking, receivedAt, ...names });
  const theirRecord = useRecord({ moment: "return", role: "customer", forOther: true, booking, receivedAt, ...names });

  const flags = captured(booking, "return");
  const recorded = flags.mine || Boolean(record.draft?.sealed);
  const returned = booking.stage === "returned" || booking.stage === "closed";
  const out = booking.stage === "out" && !booking.exit;
  const can = (action: string) => booking.can.includes(action);
  const sending = running !== null;
  // The code is asked for only while the server says it can be typed.
  const typing = out && !closed && can("enter_return_code");
  const absentAt = ownerAbsentAt(booking, queryClient.getQueryData<string>(ownerAbsentKey(number)));
  // B1: Renit's courier partner collects it. The server's tracker is the steps; no code, and nobody meets the shop.
  const courier = byRenit(booking) ? booking.courier ?? null : null;
  const steps = byRenit(booking) ? courierRows(courier?.steps, "return", now) : returnSteps(booking, recorded);
  // ENG-442: an early return asked of the shop, open or how it ended (only while the return can still be picked).
  const asked = out && courier && can("pick_return_window") ? earlyRequestCopy(courier.return?.request, courier.return.earliest, now, courier.return.window) : null;
  // How an ask ended matters only until a window is picked; while it is open it always shows.
  const early = asked && (asked.open || !courier?.return?.window) ? asked : null;
  const riderCall = riderContact(courier?.rider)?.call ?? null;

  const finish = () =>
    run("return", async () => {
      if (code.length !== CODE_LENGTH) return;
      setError(null);
      try {
        queryClient.setQueryData(bookingQueryKey(number), await returnItem(number, code));
        void queryClient.invalidateQueries("bookings");
        successFeedback();
      } catch (failure) {
        const refused = apiError(failure);
        setError(codeErrorText(refused, now));
        setClosed(codeIsClosed(refused));
        setCode("");
        setRound((r) => r + 1);
        // Anything but a wrong code means the booking is not where this screen thought: read it again.
        if (refused && refused.status > 0 && refused.code !== "wrong_code" && refused.code !== "code_locked") {
          void queryClient.invalidateQueries(bookingQueryKey(number));
        }
      }
    });

  const after = returned ? returnedCopy(booking) : null;
  // CT-35b: a basket goes back whole (D51); its items are listed and the note says so before the code.
  const many = isBasket(booking) && liveLines(booking).length > 1 ? liveLines(booking).length : 0;
  // A courier's return has no code to type (B1).
  const together = out && !byRenit(booking) ? basketReturnNote(booking) : null;

  const absentRow = out && can("report_owner_absent") && !absentAt;
  const windowSet = Boolean(courier?.return?.window);
  // While the code is typed before the item is recorded, the record's own "Record its condition" is lifted to the bar
  // (31299, ENG-434 `lift`) and Finish stays in the body under the code. Null when the card has nothing to lift (a
  // Retry, uploading): the card then keeps its button and there is no bar.
  const lifted = typing && !recorded ? liftedAction(record) : null;
  // NEW · sticky bar (next action lifted from the body), plan Decision 5, first match wins.
  const bar: BarAction | null = returned
    ? { label: "Open the booking", onPress: () => navigation.navigate("Booking", { number }) }
    : typing && recorded
      ? { label: "Finish the return", onPress: () => void finish(), loading: sending, disabled: sending || code.length !== CODE_LENGTH }
      : lifted
        ? lifted
        : can("pick_return_window") && !windowSet
        ? early?.open
          ? // 2171:31090 draws it as the neutral Secondary while the ask is open.
            { label: "Pick a last-day window instead", variant: "outline", onPress: () => navigation.navigate("BookingReturnWindow", { number }) }
          : { label: "Pick a return window", onPress: () => navigation.navigate("BookingReturnWindow", { number }) }
        : null;
  const seedScroll = design?.scrollY
    ? () => requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: design.scrollY, animated: false }))
    : undefined;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        ref={scrollRef}
        onContentSizeChange={seedScroll}
        onLayout={seedScroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        // The frames' Body: 8 above, 32 below, 16 between. With no bar the scroll's end clears the home indicator itself
        // (NonScrollableContainer already lifts it above the keyboard).
        contentContainerStyle={{ paddingHorizontal: SCREEN_GUTTER, paddingTop: 8, gap: 16, paddingBottom: 32 + (bar ? 0 : insets.bottom) }}
      >
        <View style={{ gap: 4 }}>
          <Text role="screenTitle" accessibilityRole="header">
            {many
              ? returned
                ? `${itemsText(many)} returned`
                : `Return ${itemsText(many)} to ${booking.shop.name}`
              : returned
                ? `${booking.product.title} returned`
                : `Return the ${booking.product.title}`}
          </Text>
          <Text fontSize="text-sm" tone="dim">
            {`${number} · ${byRenit(booking) ? COURIER : booking.shop.name}`}
          </Text>
        </View>

        {courier?.banner ? (
          <Notice tone={bannerTone(courier.banner)} icon="clock" title={courier.banner.title}>
            {courier.banner.body}
          </Notice>
        ) : null}

        {absentAt && out ? (
          <Notice tone="brand" icon="info">
            {ownerAbsentNote(absentAt, now)}
          </Notice>
        ) : null}

        {/* ENG-282: inside a monthly booking's minimum, an early return owes the notice month. */}
        {out && notice ? (
          <Notice tone="warning" icon="warning">
            {notice}
          </Notice>
        ) : null}

        {/* NEW · Notice · Info (brand) · Waiting for the shop (2171:31090) / Warning · The shop can't take it back early
            (2171:31194): the tone's own glyph. */}
        {early ? (
          <Notice tone={early.tone} title={early.title}>
            {early.body}
          </Notice>
        ) : null}

        <ItemList booking={booking} title={`${byRenit(booking) ? COURIER : booking.shop.name} collects`} />

        {together ? (
          <Notice tone="info" icon="info">
            {together}
          </Notice>
        ) : null}

        {/* "Steps panel" (plan Decision 3): no box. Each step keeps 20 under its words, the last one too (58 high), where
            the kit Timeline drops the last one's. While the code is typed the steps and the code sit 12 apart (31299,
            31397: the rail breaks between steps); otherwise the steps touch (courier, returned). */}
        <View style={{ gap: 12 }}>
          <View style={{ gap: typing ? 12 : 0, paddingBottom: 20 }}>
            <Timeline rows={steps.map((step) => ({ label: step.label, when: step.sub, state: step.state }))} />
          </View>
          {typing ? (
            <>
              <CodeInput
                round={round}
                disabled={sending}
                error={Boolean(error)}
                onChange={(value) => (setCode(value), setError(null))}
              />
              {error ? (
                <Text
                  fontSize="text-sm"
                  fontWeight="font-medium"
                  accessibilityRole="alert"
                  style={{ textAlign: "center", color: color.dangerStrong }}
                >
                  {error}
                </Text>
              ) : null}
            </>
          ) : null}
        </View>

        {typing && !recorded ? (
          <Button onPress={() => void finish()} loading={sending} disabled={sending || code.length !== CODE_LENGTH}>
            Finish the return
          </Button>
        ) : null}

        {/* NEW · Rider row (31607). The caption is the rider's own-phone line the call button carried before. */}
        {out ? <RiderRow rider={courier?.rider} call={riderCall} caption={riderCall?.note} /> : null}

        {out && closed ? (
          <>
            <Notice tone="warning" icon="warning">
              {error ?? "This code no longer works. Renit's desk will finish the return by phone or send a new code."}
            </Notice>
            {/* The desk can issue a new code while the two people are still at the counter. */}
            <TextButton
              label="The shop has a new code? Type it"
              onPress={() => {
                setClosed(false);
                setError(null);
              }}
            />
          </>
        ) : null}

        {/* The record can be made before the code or after it: the server takes it while the
            booking is out or returned, and the card is here in both (review r1 #2). */}
        {/* Only when the bar carries its button: the courier cards (31511, 2171:31090/31194) keep theirs. */}
        <RecordCardBody record={record} lift={lifted !== null} look={courier ? "flat" : "inset"} />
        {can("pick_return_window") && windowSet ? (
          <Button variant="outline" size="compact" onPress={() => navigation.navigate("BookingReturnWindow", { number })}>
            Change the return window
          </Button>
        ) : null}
        {out && record.state === "start" ? (
          <Notice icon="info">
            {byRenit(booking)
              ? "Before the rider comes, record its condition, then close the bag with the spare seal and type its number. Late charges stop at your recording."
              : "Record the item's condition before you hand it back. It is your proof of how you returned it."}
          </Notice>
        ) : null}
        <RecordCardBody record={theirRecord} />

        {/* "Block · What happens next" (31702): the section header, 12, then a bordered box of a SemiBold line over
            the body. */}
        {after ? (
          <View style={{ gap: 12 }}>
            <Text role="sectionTitle" accessibilityRole="header">
              What happens next
            </Text>
            <View style={{ padding: 16, gap: 4, borderWidth: 1, borderColor: color.line, borderRadius: radius.button }}>
              <Text fontSize="text-md" fontWeight="font-semibold">
                {after.title}
              </Text>
              <Text fontSize="text-sm" tone="body">
                {after.body}
              </Text>
            </View>
          </View>
        ) : null}

        {recorded ? (
          <MomentSets
            number={number}
            moment="return"
            side="customer"
            otherName="the shop"
            otherTitle="The shop's"
            // Read again only while a set is still to come and the server still takes one.
            poll={watching && recordWanted("return", booking) && !(flags.mine && flags.theirs)}
          />
        ) : null}

        {recorded && !byRenit(booking) && otherSetOffered("return", booking, flags.theirs, theirRecord.draft) ? (
          <TextButton label="The shop's phone can't record?" onPress={theirRecord.open} />
        ) : null}

        {/* A handover record that was never finished can still be finished from here. */}
        <Records role="customer" moments={["handover"]} booking={booking} receivedAt={receivedAt} {...names} />

        {/* Help is always here; the way to say the shop was not is here while it can still be said. Full-bleed List
            rows, 16 apart (the body's gap). */}
        {absentRow ? (
          <View style={{ marginHorizontal: -SCREEN_GUTTER }}>
            <ListRow
              label="The shop isn't here?"
              subLabel="Tell us and late charges stop from that moment."
              subLines={2}
              accessibilityLabel="The shop isn't here? Tell us and late charges stop from that moment."
              onPress={() => navigation.navigate("BookingReport", { number, kind: "owner_absent", role: "customer" })}
            />
          </View>
        ) : null}
        <GetHelp booking={booking} layout="list" />
      </ScrollView>

      {bar ? <BottomBar primary={bar} /> : null}
    </View>
  );
}

/**
 * BK-21, the return: record the condition again, the shop checks it against the
 * handover, then the customer types the shop's six-digit code. The code is the
 * customer's proof of return and stops the clock, so it can be typed even while
 * the photos are still uploading (poor signal at the door). Three wrong tries
 * lock it for a while and the third lock closes it; the words are the server's times.
 */
export default function ReturnScreen() {
  const { params } = useRoute<RouteProps<"BookingReturn">>();
  const focused = useIsFocused();
  const active = useAppActive();
  const watching = focused && active;
  const query = useBooking(params.number);
  const { refetch } = query;
  const booking = query.data;

  useEffect(() => {
    if (watching) void refetch();
  }, [watching, refetch]);

  // While the two people stand together: the shop's record landing changes this screen.
  const waiting = watching && booking?.stage === "out";
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => void refetch(), SLOW_POLL_MS);
    return () => clearInterval(timer);
  }, [waiting, refetch]);

  return (
    <NonScrollableContainer>
      <SubpageHeader title="Return" />
      {booking ? (
        <Return booking={booking} receivedAt={query.dataUpdatedAt} watching={watching} />
      ) : query.isError ? (
        <BookingLoadError error={query.error} what="this booking" onRetry={() => void refetch()} />
      ) : (
        <BookingLoading label="Loading your booking" />
      )}
    </NonScrollableContainer>
  );
}
