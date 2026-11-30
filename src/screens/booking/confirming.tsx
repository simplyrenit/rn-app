import { CancelSheet, CancelSheetHandle } from "@/components/booking/cancel-sheet";
import { GetHelp } from "@/components/booking/get-help";
import { MoneyLine, Notice, SummaryCard, TextButton } from "@/components/booking/parts";
import { PushNotice } from "@/components/booking/push-notice";
import { Timeline } from "@/components/booking/timeline";
import { useServerNow } from "@/components/booking/use-server-now";
import { Text } from "@/components/core";
// By path: tests mock the barrel. The kit bar in children mode, for the frames' hand-drawn link bars.
import { BottomBar as KitBottomBar } from "@/components/core/bottom-bar";
import { BookingCustomer, RingStep, TimelineRow, bookingHow, datesLine, money, ringCopy } from "@/lib/booking";
import { byRenit } from "@/lib/delivery";
import { SCREEN_GUTTER, radius } from "@/lib/design-tokens";
import { useTheme } from "@/lib/theme";
import { useRoute } from "@react-navigation/native";
import React, { useEffect, useRef } from "react";
import { ScrollView, View } from "react-native";
import { BellIcon, ClockIcon, PhoneIcon } from "react-native-heroicons/outline";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const ICONS = { bell: BellIcon, phone: PhoneIcon, clock: ClockIcon } as const;

/**
 * A ring step as a kit Timeline step (figma/00 2074:14356): the step happening now is the kit's Current, its line
 * under it only when it has one (2089:32490, 32561; the plain ring of 24858 has none). It still reads out "now".
 */
const timelineRow = (step: RingStep): TimelineRow & { a11yState?: string } => ({
  label: step.label,
  when: step.state === "active" ? step.sub ?? "" : "",
  state: step.state === "done" ? "done" : step.state === "active" ? "next" : "todo",
  a11yState: step.state === "active" ? "now" : undefined,
});

/** The design fixture's seed (dev builds only): open the cancel sheet, and where to scroll for a crop. */
type ConfirmingSeed = { sheet?: "cancel"; scrollY?: number };

/**
 * BK-04 and BK-05, "Confirming your booking": the one screen the customer sees
 * while the owner is asked. It says what is happening ("Ringing the owner",
 * "Calling the owner", "Ringing again", or that a closed shop is asked when it
 * opens) and never how long is left: no countdown, no number of minutes.
 *
 * It holds nothing. The parent reads the booking from the server every 3
 * seconds while it rings, and this view is replaced the moment the answer is in.
 */
export function Confirming({ booking, receivedAt }: { booking: BookingCustomer; receivedAt: number }) {
  const { color } = useTheme();
  const insets = useSafeAreaInsets();
  const cancelSheet = useRef<CancelSheetHandle>(null);
  const scroll = useRef<ScrollView>(null);
  const route = useRoute();
  // A release build constant-folds `__DEV__` and never reads the seed.
  const design = __DEV__ ? (route.params as { design?: ConfirmingSeed } | undefined)?.design : undefined;
  useEffect(() => {
    // Opens once the sheet's outcome is in and measured (05 2089:32636), never by a tap.
    if (design?.sheet === "cancel") cancelSheet.current?.presentWhenReady?.();
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // "Asked at 10:00 am tomorrow" is said against the server's day, not this phone's (P3-17).
  const copy = ringCopy(booking, useServerNow(booking.server_time, receivedAt));
  const Icon = ICONS[copy.icon];
  const amount = money(booking.money.booking_amount);
  const canCancel = booking.can.includes("cancel");
  // A cancel before the shop opens is never counted; while it rings there are three a day.
  const limitReached =
    !canCancel && booking.ring_state !== "waiting_to_open" && booking.cancels_left_today <= 0;

  // The frames' hand-drawn link bar (24858, 32490, 32561): 12 above its content and the kit's 21 strip under it.
  const linkBar = { paddingTop: 12, paddingBottom: 21 + insets.bottom };

  const seedScroll = design?.scrollY
    ? () => requestAnimationFrame(() => scroll.current?.scrollTo({ y: design.scrollY, animated: false }))
    : undefined;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        ref={scroll}
        showsVerticalScrollIndicator={false}
        // Again on layout: the bar below comes and goes while the booking loads, and the offset clamped to the taller
        // view would stay.
        onContentSizeChange={seedScroll}
        onLayout={seedScroll}
        contentContainerStyle={{
          paddingHorizontal: SCREEN_GUTTER,
          paddingTop: 16,
          // With no bar below (nothing to cancel), the end of the scroll clears the home indicator itself.
          paddingBottom: canCancel || limitReached ? 24 : 24 + insets.bottom,
          gap: 24,
        }}
      >
        {/* The rings stay 128/96 brand (REVIEW b2-07, still open: each status hero as its frame draws it). */}
        <View style={{ alignItems: "center", gap: 16 }}>
          <View
            style={{
              width: 128,
              height: 128,
              borderRadius: radius.full,
              borderWidth: 1,
              borderColor: color.brandPanelLine,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <View
              style={{
                width: 96,
                height: 96,
                borderRadius: radius.full,
                backgroundColor: color.brandPanel,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Icon size={36} color={color.brandText} />
            </View>
          </View>
          <Text role="screenTitle" accessibilityRole="header" style={{ textAlign: "center" }}>
            {copy.title}
          </Text>
        </View>

        {/* "Steps": no card (REVIEW b3-02), 16 above and below; the last kit step keeps its own 20 under its words. */}
        {/* Read out when the step changes, for someone not looking at the screen. */}
        <View accessibilityLiveRegion="polite" style={{ paddingTop: 16, paddingBottom: 16 + 20 }}>
          <Timeline rows={copy.steps.map(timelineRow)} />
        </View>

        <Text fontSize="text-sm" lineHeight={20} tone="body" style={{ textAlign: "center" }}>
          {copy.body}
        </Text>

        <SummaryCard
          title={booking.product.title}
          image={booking.product.cover_image}
          lines={[datesLine(booking), `${bookingHow(booking)} · ${booking.shop.name}`]}
          // The 05 Footer pads 12/16 (24858, 32490, 32561); SummaryCard pads `space.md` (14) all round, which 06's
          // booking details keeps, so the line moves 2 in from the sides and 2 out at the top and bottom.
          footer={
            <View style={{ marginVertical: -2, marginHorizontal: 2 }}>
              <MoneyLine label="Paid now · counts toward the rent" amount={amount} />
            </View>
          }
        />

        <PushNotice ask />

        <GetHelp booking={booking} layout="list" />
      </ScrollView>

      {canCancel ? (
        <KitBottomBar style={linkBar}>
          <TextButton
            label={`Cancel request · ${amount} comes back`}
            tone="danger"
            onPress={() => cancelSheet.current?.present()}
          />
        </KitBottomBar>
      ) : limitReached ? (
        // CT-49: say what still works and when, as a warning, with no button that does nothing (FIXES-r1 B3 row 6).
        <KitBottomBar style={linkBar}>
          <Notice tone="warning" icon="warning" title="You've cancelled as many requests as you can today">
            {`You can't cancel while ${booking.shop.name} is deciding. If they accept, you can cancel then, but Renit keeps the ${amount}. You can cancel requests again after midnight.`}
          </Notice>
        </KitBottomBar>
      ) : null}

      <CancelSheet ref={cancelSheet} number={booking.number} courier={byRenit(booking)} booking={booking} />
    </View>
  );
}
