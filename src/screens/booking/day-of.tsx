import { bookingQueryKey } from "@/backend/bookings";
import { setDayStatus } from "@/backend/handover";
import { CollectItems, NotHereSheet, useItemTicks } from "@/components/booking/collect-items";
import { GetHelp } from "@/components/booking/get-help";
import { Notice, Panel, Pill } from "@/components/booking/parts";
// By path, not the barrel: tests mock the barrel.
import { BottomBar } from "@/components/core/bottom-bar";
import { ListRow } from "@/components/core/list-row";
import { useServerNow } from "@/components/booking/use-server-now";
import { ClaimRows } from "@/components/claims/claim-rows";
import { CodeBoxes } from "@/components/capture/code";
import { RecordCard, RecordCardBody, useRecord } from "@/components/capture/record-card";
import { Text } from "@/components/core";
import { Block, CallButton, StatusButtons, useGuardedTap } from "@/components/handover/parts";
import { apiError } from "@/lib/api-error";
import { BookingCustomer, BookingLine } from "@/lib/booking";
import { Ticks, liveLines, manyItems, theItems, ticksCaption } from "@/lib/booking-lines";
import { recordOpens } from "@/lib/capture";
import {
  callCopy,
  dayBlock,
  dayErrorText,
  dayOfCopy,
  mapsUrl,
  noShowCopy,
  reached,
  statusButtons,
  statusNote,
  theirStatusLine,
  whenShort,
} from "@/lib/day-of";
import { SCREEN_GUTTER, radius, space } from "@/lib/design-tokens";
import { useTheme } from "@/lib/theme";
import { toast } from "@/lib/toast";
import { useTypedNavigation } from "@/lib/types";
import { BottomSheetModal } from "@gorhom/bottom-sheet";
import { useRoute } from "@react-navigation/native";
import React, { useEffect, useRef, useState } from "react";
import { Linking, Platform, ScrollView, TouchableOpacity, View } from "react-native";
import { ClockIcon, MapPinIcon } from "react-native-heroicons/outline";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQueryClient } from "react-query";

/** Dev only: a design fixture's `route.params.design` (06 2089:35767 … 36846). */
type DayOfSeed = {
  /** Where the body starts, for a crop of a long frame. */
  scrollY?: number;
  /** A line id: its "Not here" sheet opens after mount (36846). */
  notHere?: number | string;
  /** The item ticks' first draft (35964): `useItemTicks` never sends or remembers it. */
  ticks?: Ticks;
  /** The Get help sheet opens after mount, on "Request sent" for `"sent"` (36633, 36742). */
  help?: "open" | "sent";
};

/**
 * BK-14, the day of the handover, for a booking that is `ready`: everything is
 * paid, so the address, the three preset buttons, Call and the handover code are
 * here, then the capture. The customer shows the code; the owner types it.
 *
 * What is offered follows the server's `can` list and its own times
 * (`day.call_from`, `day.no_show_from`), read against the server's clock. Each
 * tap is sent once, and after any refusal the booking is read again.
 *
 * 2.1 (06 2089:35767 … 36101): the first record button is the screen's bar (REVIEW b3-01), and the link rows are
 * full-bleed List rows with no card around them (b3-02).
 */
export function DayOf({ booking, receivedAt }: { booking: BookingCustomer; receivedAt: number }) {
  const navigation = useTypedNavigation();
  const { color } = useTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const route = useRoute();
  // A release build constant-folds `__DEV__` and never reads the seed.
  const design = __DEV__ ? (route.params as { design?: DayOfSeed } | undefined)?.design : undefined;
  const scroll = useRef<ScrollView>(null);
  // Moved on twice a minute: the buttons and the no-show row open by the clock.
  const now = useServerNow(booking.server_time, receivedAt, 30_000);
  const { running, run } = useGuardedTap();
  // The customer's own handover record: the one rule decides what is offered (`recordState`).
  const names = { title: `${booking.product.title} · ${booking.shop.name}`, other: "the shop" };
  const record = useRecord({ moment: "handover", role: "customer", booking, receivedAt, ...names });

  const { number } = booking;
  const day = dayBlock(booking);
  const can = (action: string) => booking.can.includes(action);
  const copy = dayOfCopy(booking, now);
  const their = theirStatusLine("customer", booking.delivery_mode, day.their_status, "The shop", { at: day.their_status_at, now });
  const noShow = noShowCopy("customer", day, "The shop", now);
  // Nothing left for the customer to shoot: the next thing is to compare the two sets.
  const recorded = !recordOpens(record.state);
  const map = booking.delivery_mode === "pickup" ? mapsUrl(booking.shop.coordinates, booking.shop.name, Platform.OS === "ios") : null;
  const call = callCopy("customer", day, "the shop", now);

  // D44, CT-34: on a booking of several items each is ticked Got it or Not here before the code shows. The ticks open with
  // the calls, two hours before the window (the server refuses them earlier).
  // One item left after a partial accept is handed over as one item, as before.
  const basket = manyItems(booking);
  const items = useItemTicks(booking, now, design?.ticks);
  const notHereSheet = useRef<BottomSheetModal>(null);
  const [missingLine, setMissingLine] = useState<BookingLine | null>(null);
  const notHere = items.done ? liveLines(booking).filter((line) => items.ticks[line.id] === "not_here") : [];
  const showCode = Boolean(day.handover_code) && !booking.claim_open && (!basket || items.done);

  useEffect(() => {
    const line = design?.notHere != null ? liveLines(booking).find((l) => String(l.id) === String(design.notHere)) : null;
    if (!line) return;
    setMissingLine(line);
    // The repo's seeded-sheet delay: the modal host is mounted by then.
    const timer = setTimeout(() => notHereSheet.current?.present(), 300);
    return () => clearTimeout(timer);
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const seedScroll = design?.scrollY
    ? () => requestAnimationFrame(() => scroll.current?.scrollTo({ y: design.scrollY, animated: false }))
    : undefined;

  const tapStatus = (status: "on_my_way" | "running_late" | "i_am_here") =>
    run(status, async () => {
      try {
        queryClient.setQueryData(bookingQueryKey(number), await setDayStatus<BookingCustomer>(number, status));
      } catch (error) {
        const failure = apiError(error);
        toast.error("That didn't go through", { message: dayErrorText(failure, now) });
        // Whatever refused it, the booking on screen is out of date: the server's stage is the truth.
        if (failure && failure.status > 0) void queryClient.invalidateQueries(bookingQueryKey(number));
      }
    });

  // One item: the code with no card around it (35891, b3-02). A basket's, still locked behind the ticks, is a 16-padded
  // card (35964).
  const codeSection = (
    <Block title="Your handover code" titleWeight="semibold" boxed={basket} gap={16} padding={16}>
      {showCode && day.handover_code ? <CodeBoxes code={day.handover_code} /> : null}
      <Text fontSize="text-sm" lineHeight={20} tone="body" style={{ textAlign: "center" }}>
        {basket && !items.done && !booking.claim_open ? ticksCaption(booking, items.ticks) : copy.codeNote}
      </Text>
    </Block>
  );
  // The record's own state while it uploads, waits or needs the customer, and the shop's; the first button is the bar.
  const recordSection = (
    <>
      <RecordCardBody record={record} skip={["start"]} />
      <RecordCard moment="handover" role="customer" forOther booking={booking} receivedAt={receivedAt} {...names} />

      {booking.claim_open ? (
        <Notice tone="warning" icon="clock">
          Renit is looking at your report. You will hear by the end of tomorrow. Nothing is charged or refunded until then.
        </Notice>
      ) : null}
    </>
  );
  // b3-01: the record's next step sits in the sticky bar (35767, 35891, 35964, 36101). "Check both sets" has no frame
  // and takes the same place. While a report is open there is no bar.
  const barAction = booking.claim_open
    ? null
    : recorded
      ? { label: "Check both sets of photos", onPress: () => navigation.navigate("BookingCheck", { number }) }
      : record.state === "start"
        ? { label: "Start recording the condition", onPress: record.open }
        : null;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        ref={scroll}
        showsVerticalScrollIndicator={false}
        onContentSizeChange={seedScroll}
        onLayout={seedScroll}
        contentContainerStyle={{
          paddingHorizontal: SCREEN_GUTTER,
          paddingTop: 8,
          // With no bar below, the end of the scroll clears the home indicator itself.
          paddingBottom: barAction ? 24 : 24 + insets.bottom,
          gap: 16,
        }}
      >
        <Text role="screenTitle" accessibilityRole="header">
          {copy.title}
        </Text>

        <Panel>
          {map ? (
            <TouchableOpacity
              accessibilityRole="link"
              accessibilityLabel={`Open ${booking.shop.name} in Maps`}
              activeOpacity={0.8}
              onPress={() => void Linking.openURL(map).catch(() => toast.error("Maps could not be opened"))}
              style={{ height: 120, backgroundColor: color.surfaceMuted, alignItems: "center", justifyContent: "center", gap: space.xs }}
            >
              <View
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: radius.full,
                  backgroundColor: color.surface,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <MapPinIcon size={22} color={color.brandText} />
              </View>
              <Text fontSize="text-xs" lineHeight={16} fontWeight="font-semibold" tone="brand">
                Open in Maps
              </Text>
            </TouchableOpacity>
          ) : null}
          <View style={{ padding: 16, gap: 2 }}>
            <Text fontSize="text-md" lineHeight={24} fontWeight="font-semibold">
              {copy.place.name}
            </Text>
            {copy.place.address ? (
              <Text fontSize="text-sm" lineHeight={20} tone="body" selectable>
                {copy.place.address}
              </Text>
            ) : null}
          </View>
          {copy.window ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: space.sm,
                padding: 16,
                borderTopWidth: 1,
                borderTopColor: color.line,
              }}
            >
              <ClockIcon size={20} color={color.brandText} />
              <Text fontSize="text-md" lineHeight={24} fontWeight="font-semibold" style={{ flex: 1 }}>
                {copy.window}
              </Text>
              <Text fontSize="text-xs" lineHeight={16} tone="dim">
                Arrival window
              </Text>
            </View>
          ) : null}
        </Panel>

        {their ? (
          <View style={{ flexDirection: "row" }}>
            <Pill label={their} tone="success" />
          </View>
        ) : null}

        <View style={{ gap: space.xs }}>
          <StatusButtons
            buttons={statusButtons("customer", booking.delivery_mode)}
            mine={day.my_status}
            disabled={!can("set_status") || !reached(day.call_from, now)}
            sending={running}
            onTap={(status) => void tapStatus(status)}
          />
          {statusNote(day, now) ? (
            <Text fontSize="text-xs" lineHeight={16} tone="dim" style={{ textAlign: "center" }}>
              {statusNote(day, now)}
            </Text>
          ) : null}
        </View>

        {/* 36101 draws the shut button whole at 50%, its label still purple. */}
        <CallButton copy={call} faded />

        {copy.idNote ? (
          <Notice tone="info" icon="info">
            {copy.idNote}
          </Notice>
        ) : null}

        {basket ? (
          <CollectItems
            booking={booking}
            ticks={items.ticks}
            sent={items.posted !== null}
            sending={items.sending}
            failed={items.failed}
            open={reached(day.call_from, now)}
            closedNote={
              day.call_from ? `You can tick these from ${whenShort(day.call_from, now)}.` : "You can tick these once an arrival window is picked."
            }
            onTick={(line) => void items.tick(line, "got")}
            onUndo={items.undo}
            onRetry={items.retry}
            onNotHere={(line) => {
              setMissingLine(line);
              notHereSheet.current?.present();
            }}
          />
        ) : null}

        {/* CT-45c: taken without one item. Renit files its report once the code is typed (ENG-337). */}
        {notHere.length ? (
          <Notice tone="warning" icon="warning" title={`Not here: ${theItems(notHere)}`}>
            Show your code for the rest. Once it is typed, Renit's desk gets a report on what is missing and can refund up to
            its rent. You'll hear by the end of tomorrow.
          </Notice>
        ) : null}

        {/* CT-34b: on a basket the items are recorded first, then the code is shown (FIXES-r1 B3 row 9). The record
            button moved to the bar, so the step heading stands alone (REVIEW, still open; drawn as 35964 has it). */}
        {basket ? (
          <Text role="sectionTitle" accessibilityRole="header">
            {`1 · Record ${theItems(liveLines(booking).filter((line) => items.ticks[line.id] !== "not_here"))}`}
          </Text>
        ) : null}
        {basket ? recordSection : codeSection}
        {basket ? (
          <Text role="sectionTitle" accessibilityRole="header">
            2 · Show this code
          </Text>
        ) : null}
        {basket ? codeSection : recordSection}

        <ClaimRows ids={booking.claims} role="customer" />

        {/* Full-bleed List rows, 16 apart (the body's gap), undoing the gutter. */}
        <View style={{ marginHorizontal: -SCREEN_GUTTER, gap: 16 }}>
          <ListRow
            label={noShow.title}
            subLabel={noShow.sub}
            subLines={4}
            disabled={!noShow.open || !can("no_show")}
            accessibilityLabel={`${noShow.title} ${noShow.sub}`}
            onPress={() => navigation.navigate("BookingReport", { number, kind: "no_show", role: "customer" })}
          />
          {can("refuse_at_door") && !booking.claim_open ? (
            <ListRow
              label="Not as described?"
              subLabel="Tell Renit before you show the code, with photos."
              subLines={2}
              accessibilityLabel="Not as described? Tell Renit before you show the code, with photos."
              onPress={() => navigation.navigate("BookingRefuse", { number })}
            />
          ) : null}
          <ListRow
            label="Booking details"
            subLabel="The timeline, your payments, changing the time or cancelling."
            subLines={2}
            accessibilityLabel="Booking details The timeline, your payments, changing the time or cancelling."
            onPress={() => navigation.navigate("BookingDetails", { number })}
          />
        </View>
        <GetHelp booking={booking} layout="list" seed={design?.help} />
      </ScrollView>

      {barAction ? (
        <BottomBar primary={{ ...barAction, accessibilityLabel: barAction.label }} />
      ) : null}

      <NotHereSheet
        ref={notHereSheet}
        booking={booking}
        line={missingLine}
        ticks={items.ticks}
        callNumber={call.number}
        canRefuse={can("refuse_at_door") && !booking.claim_open}
        onTake={(line) => void items.tick(line, "not_here")}
        onRefuse={() => navigation.navigate("BookingRefuse", { number })}
      />
    </View>
  );
}
