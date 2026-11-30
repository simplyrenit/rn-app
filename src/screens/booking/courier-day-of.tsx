import { GetHelp } from "@/components/booking/get-help";
import { BottomBar, Notice, Panel } from "@/components/booking/parts";
import { Timeline } from "@/components/booking/timeline";
import { useServerNow } from "@/components/booking/use-server-now";
import { ClaimRows } from "@/components/claims/claim-rows";
import { RecordCardBody, useRecord } from "@/components/capture/record-card";
import { Button, Text } from "@/components/core";
// By path, not the barrel: tests mock the barrel, and ListRow is not in their mocks.
import { ListRow } from "@/components/core/list-row";
import { Block, CallButton } from "@/components/handover/parts";
import { RiderRow } from "@/components/handover/rider-row";
import { BookingCustomer } from "@/lib/booking";
import { recordOpens } from "@/lib/capture";
import {
  bannerTone,
  callCopy,
  courierDoorTips,
  courierMayRecord,
  courierRows,
  dayBlock,
  dayOfCopy,
  openByLine,
} from "@/lib/day-of";
import { COURIER, riderContact } from "@/lib/delivery";
import { SCREEN_GUTTER, space } from "@/lib/design-tokens";
import { useTheme } from "@/lib/theme";
import { useTypedNavigation } from "@/lib/types";
import { useRoute } from "@react-navigation/native";
import React, { useRef } from "react";
import { ScrollView, View } from "react-native";
import { ClockIcon } from "react-native-heroicons/outline";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/**
 * BK-14 for a booking Renit's courier partner carries (B1, Figma C3 and C4): the server's tracker and the desk's banner
 * instead of the preset buttons, no handover code and no "The shop isn't here?" (neither side meets the other), and Call
 * goes to Renit's desk. While a rider is on the leg there is also "Track rider" and a call to the rider (ENG-414). The customer opens it on camera: from the moment the rider has it, and within 30 minutes of the
 * desk's "delivered" (`courier.open_by`, the server's clock). That record starts the rental (ENG-415); without one,
 * the courier company's own delivery proof does after two desk hours (never on a desk-booked leg), and the server's
 * steps say when.
 *
 * Every step and its words are the server's; this screen only draws them.
 */
export function CourierDayOf({ booking, receivedAt }: { booking: BookingCustomer; receivedAt: number }) {
  const navigation = useTypedNavigation();
  const { color } = useTheme();
  const insets = useSafeAreaInsets();
  // Dev only (ENG-431, the route-param seed): a design fixture's scroll offset, for the crops of 2089:36971. Release
  // builds constant-fold `__DEV__`, so the seed is never read there.
  const route = useRoute();
  const design = __DEV__ ? (route.params as { design?: { scrollY?: number } } | undefined)?.design : undefined;
  const scrollRef = useRef<ScrollView>(null);
  // Moved on twice a minute: the minutes left to open it count down by the server's clock.
  const now = useServerNow(booking.server_time, receivedAt, 30_000);
  const names = { title: `${booking.product.title} · ${COURIER}`, other: "the shop" };
  const record = useRecord({ moment: "handover", role: "customer", booking, receivedAt, ...names });

  const { number, courier } = booking;
  const day = dayBlock(booking);
  const can = (action: string) => booking.can.includes(action);
  const copy = dayOfCopy(booking, now);
  // Nothing left for the customer to shoot: the next thing is to compare it with the shop's packing set.
  const recorded = !recordOpens(record.state);
  const opening = !booking.claim_open && record.state === "start" && courierMayRecord(courier);

  const seedScroll = design?.scrollY
    ? () => requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: design.scrollY, animated: false }))
    : undefined;
  const refusable = can("refuse_at_door") && !booking.claim_open;
  const call = callCopy("customer", day, COURIER, now, true);
  // NEW · Rider row (plan Decision 2, default): its phone disc dials the rider's own phone (ENG-414), as "Call Ravi"
  // did; the caption is the masked line's note. The masked "Call via Renit" below keeps its own gating.
  const riderCall = riderContact(courier?.rider)?.call ?? null;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        ref={scrollRef}
        onContentSizeChange={seedScroll}
        onLayout={seedScroll}
        showsVerticalScrollIndicator={false}
        // 2089:36971 Body: 8 above, 24 below, 16 between; the List rows run full width (`marginHorizontal` below). With
        // no bar (nothing to record yet, or recorded) the scroll keeps the home-indicator inset itself.
        contentContainerStyle={{
          paddingHorizontal: SCREEN_GUTTER,
          paddingTop: space.sm,
          paddingBottom: 24 + (opening ? 0 : insets.bottom),
          gap: 16,
        }}
      >
        <Text role="screenTitle" accessibilityRole="header">
          {copy.title}
        </Text>

        {courier?.banner ? (
          <Notice tone={bannerTone(courier.banner)} icon="clock" title={courier.banner.title}>
            {courier.banner.body}
          </Notice>
        ) : null}

        {/* "Tracker (server steps)": the kit Timeline in a 16-padded card. The frame's last step keeps its 20 under the
            words (Rental started is 40 high, 2089:37117), where the kit Timeline drops it, so the card adds it. */}
        <Panel style={{ padding: 16, paddingBottom: 16 + 20 }}>
          <Timeline rows={courierRows(courier?.steps, "out", now).map((row) => ({ label: row.label, when: row.sub, state: row.state }))} />
        </Panel>
        {/* The caption speaks for the disc: it dials the rider's own phone, so it says so (the masked line's privacy note stays with Call via Renit below). */}
        <RiderRow rider={courier?.rider} call={riderCall} caption={riderCall?.note} />

        {/* The record's own state while it uploads, waits or needs the customer; its first button is in the bar. */}
        <RecordCardBody record={record} skip={["start"]} />

        {booking.claim_open ? (
          <Notice tone="warning" icon="clock">
            Renit is looking at your report. You will hear by the end of tomorrow. Nothing is charged or refunded until then.
          </Notice>
        ) : recorded ? (
          <>
            <Notice icon="info">Your rental starts as soon as your recording reaches Renit.</Notice>
            <Button variant="outline" onPress={() => navigation.navigate("BookingCheck", { number })}>
              Check it against the shop's photos
            </Button>
          </>
        ) : null}

        <CallButton copy={call} />

        {/* "Place" (2089:37055): Where (16 padding, 2 between), then the Window row under a hairline. */}
        <Panel>
          <View style={{ padding: 16, gap: 2 }}>
            <Text fontSize="text-md" fontWeight="font-semibold">
              {copy.place.name}
            </Text>
            {copy.place.address ? (
              <Text fontSize="text-sm" tone="body" selectable>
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
              <ClockIcon size={20} color={color.brandText} strokeWidth={1.5} />
              <Text fontSize="text-md" fontWeight="font-semibold" style={{ flex: 1 }}>
                {copy.window}
              </Text>
              <Text fontSize="text-xs" tone="dim">
                Arrival window
              </Text>
            </View>
          ) : null}
        </Panel>

        {recorded ? null : (
          <Block title="When it arrives" gap={12} padding={16} titleWeight="semibold">
            {courierDoorTips(courier?.seal, courier?.early_from).map((line) => (
              <Text key={line} fontSize="text-sm" tone="body">
                {`•  ${line}`}
              </Text>
            ))}
          </Block>
        )}

        <ClaimRows ids={booking.claims} role="customer" />

        {/* b3-02: full-bleed List rows, not a card of rows. */}
        {refusable ? (
          <View style={{ marginHorizontal: -SCREEN_GUTTER }}>
            <ListRow
              label="Problem at the door?"
              subLabel="Seal broken or box damaged? Record it before you open it."
              subLines={2}
              accessibilityLabel="Problem at the door? Seal broken or box damaged? Record it before you open it."
              onPress={() => navigation.navigate("BookingRefuse", { number })}
            />
          </View>
        ) : null}
        <View style={{ marginHorizontal: -SCREEN_GUTTER }}>
          <ListRow
            label="Booking details"
            subLabel="The timeline, your payments, or cancelling."
            subLines={2}
            accessibilityLabel="Booking details The timeline, your payments, or cancelling."
            onPress={() => navigation.navigate("BookingDetails", { number })}
          />
        </View>
        <GetHelp booking={booking} layout="list" />
      </ScrollView>

      {/* b3-01: "Open it on camera" in the bar, the minutes left (or the first-recording line) in the strip above. */}
      {opening ? (
        <BottomBar smallPrint={openByLine(courier?.open_by, now)}>
          <Button onPress={record.open}>Open it on camera</Button>
        </BottomBar>
      ) : null}
    </View>
  );
}
