import { answerWindowChange, bookingQueryKey, fetchCancelOutcome } from "@/backend/bookings";
import { CancelSheet, CancelSheetHandle } from "@/components/booking/cancel-sheet";
import { BookingItems, ReviewItems, StillInCart } from "@/components/booking/items";
import { GetHelp } from "@/components/booking/get-help";
import { ClaimRows } from "@/components/claims/claim-rows";
import { Records } from "@/components/capture/record-card";
import { Notice, Panel, SummaryCard } from "@/components/booking/parts";
// By path, not the barrel: tests mock the barrel, and SectionHeader is not in their mocks.
import { SectionHeader } from "@/components/core/section-header";
import { PaymentSchedule } from "@/components/booking/payment-schedule";
import { PaymentsList } from "@/components/booking/payments-list";
import { Timeline } from "@/components/booking/timeline";
import { Button, Text } from "@/components/core";
import { apiError } from "@/lib/api-error";
import { canPayPeriod, isMonthly } from "@/lib/billing";
import {
  BookingCustomer,
  bookingBanner,
  bookingHow,
  CancelOutcome,
  cancelHint,
  cancelledKey,
  datesLine,
  deliveryPlace,
  money,
  timelineRows,
  todayIst,
  windowErrorText,
  windowRequestCopy,
} from "@/lib/booking";
import { isBasket, lapseBanner, lapseNotice, moreBadge } from "@/lib/booking-lines";
import { COURIER, byRenit } from "@/lib/delivery";
import { SCREEN_GUTTER, radius, space } from "@/lib/design-tokens";
import { correctedNow } from "@/lib/server-clock";
import { kmText } from "@/lib/shop";
import { useTheme } from "@/lib/theme";
import { toast } from "@/lib/toast";
import { useTypedNavigation } from "@/lib/types";
import { useRoute } from "@react-navigation/native";
import React, { useRef, useState } from "react";
import { ScrollView, TouchableOpacity, View } from "react-native";
import { CheckCircleIcon, ChevronRightIcon, ClockIcon, MapPinIcon, XCircleIcon } from "react-native-heroicons/outline";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery, useQueryClient } from "react-query";

/**
 * BK-08, the booking screen: where the booking stands, what happened and what
 * comes next, every payment and refund with its status (N16), and what the
 * customer can do now. What is offered follows the server's `can` list, so the
 * screen never shows a button the server would refuse.
 *
 * The deposit is paid from here ("Pay the deposit", BK-13) whenever the server
 * allows it, asked for or not. The day of the handover and the rental have their
 * own screens (`day-of.tsx`, `rental-active.tsx`) and link back to this one.
 */
export function BookingDetails({ booking, receivedAt }: { booking: BookingCustomer; receivedAt: number }) {
  const navigation = useTypedNavigation();
  // Dev-only seed (ENG-431 design fixtures, 06 2089:33282's lower crops): scroll the page by `scrollY`.
  const route = useRoute();
  const design = __DEV__ ? (route.params as { design?: { scrollY?: number } } | undefined)?.design : undefined;
  const scroll = useRef<ScrollView>(null);
  const seedScroll = design?.scrollY
    ? () => requestAnimationFrame(() => scroll.current?.scrollTo({ y: design.scrollY, animated: false }))
    : undefined;
  const { color } = useTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const cancelSheet = useRef<CancelSheetHandle>(null);
  const [answering, setAnswering] = useState<"accept" | "decline" | null>(null);
  const busy = useRef(false);

  // A basket's rent that wasn't paid says when, and what became of the ₹99 (CT-29); everything else is as before.
  const banner = {
    ...bookingBanner(booking, queryClient.getQueryData<CancelOutcome>(cancelledKey(booking.number))),
    ...lapseBanner(booking),
  };
  const lapse = lapseNotice(booking);
  const rows = timelineRows(booking);
  const request = windowRequestCopy(booking);
  const can = (action: string) => booking.can.includes(action);

  // What cancelling would cost right now, for the line under "Cancel booking". Asked
  // again whenever the stage or the window moves, since the answer changes with them.
  const cancelQuery = useQuery(
    ["booking-cancel", booking.number, booking.stage, booking.window?.start ?? null],
    () => fetchCancelOutcome(booking.number),
    { enabled: can("cancel"), staleTime: 0, retry: 0 }
  );

  const answer = async (accept: boolean) => {
    if (busy.current) return;
    busy.current = true;
    setAnswering(accept ? "accept" : "decline");
    try {
      queryClient.setQueryData(bookingQueryKey(booking.number), await answerWindowChange(booking.number, accept));
      toast.success(accept ? "Arrival time moved" : "Kept your arrival time");
    } catch (error) {
      const failure = apiError(error);
      toast.error("We couldn't send your answer", { message: windowErrorText(failure) });
      if (failure && failure.status > 0) void queryClient.invalidateQueries(bookingQueryKey(booking.number));
    } finally {
      busy.current = false;
      setAnswering(null);
    }
  };

  const tint = {
    // Ready waits for the handover window: the frame's clock (06 2089:33282), still on the success wash.
    success: { bg: color.successWash, fg: color.success, Icon: booking.stage === "ready" ? ClockIcon : CheckCircleIcon },
    brand: { bg: color.brandPanel, fg: color.brandText, Icon: ClockIcon },
    warning: { bg: color.warningWash, fg: color.warning, Icon: XCircleIcon },
    neutral: { bg: color.surfaceRaised, fg: color.textBody, Icon: booking.exit ? XCircleIcon : CheckCircleIcon },
  }[banner.tone];

  // The shop's exact address is on the booking only once the deposit is paid (stage `ready`).
  // Drawn only when it is text: anything else from the server must not reach a <Text>.
  const address = typeof booking.shop.address === "string" && booking.shop.address ? booking.shop.address : null;
  // Owner delivery: the customer's own address, as it was chosen at Book now.
  const delivery = deliveryPlace(booking.delivery_address);
  const where =
    booking.delivery_mode === "pickup"
      ? address ??
        [
          booking.distance_km ? `${kmText(booking.distance_km)} away.` : null,
          // An extension has no handover: the item is already with the customer.
          booking.extends ? "The item stays with you." : booking.is_open ? "The full address shows once the deposit is paid." : null,
        ]
          .filter(Boolean)
          .join(" ")
      : delivery
        ? `Delivered to ${delivery.title}: ${delivery.line}`
        : byRenit(booking)
          ? `${COURIER} brings it to your address.`
          : "The shop brings it to your address.";

  return (
    // 06 2089:33282 Body: 16 above, 24 between, 24 at the sides (the Get help List row bleeds to the edge), 8 below.
    <ScrollView
      ref={scroll}
      showsVerticalScrollIndicator={false}
      onContentSizeChange={seedScroll}
      onLayout={seedScroll}
      contentContainerStyle={{
        paddingHorizontal: SCREEN_GUTTER,
        paddingTop: 16,
        paddingBottom: insets.bottom + 8,
        gap: 24,
      }}
    >
      {/* Status banner: r12, 16 padding, 12 to the text; title 18/24 Bold over the sub at 70%. */}
      <View
        accessible
        accessibilityLabel={banner.sub ? `${banner.title}. ${banner.sub}` : banner.title}
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          padding: 16,
          borderRadius: radius.button,
          backgroundColor: tint.bg,
        }}
      >
        <tint.Icon size={32} color={tint.fg} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text fontSize="text-base" lineHeight={24} fontWeight="font-bold">
            {banner.title}
          </Text>
          {banner.sub ? (
            <Text fontSize="text-sm" tone="body">
              {banner.sub}
            </Text>
          ) : null}
        </View>
      </View>

      {lapse ? (
        <Notice tone={lapse.tone === "success" ? "success" : "info"} icon={lapse.tone === "success" ? "check" : "info"} title={lapse.title}>
          {lapse.body}
        </Notice>
      ) : null}

      {/* D6, CT-41: a basket that ended before the rent leaves its items in the cart. Drawn from the cart itself. */}
      {booking.exit && isBasket(booking) ? <StillInCart booking={booking} /> : null}

      {/* ENG-342: once the rental closes, reviewing it is the one thing left to do here. */}
      <ReviewItems booking={booking} />

      {can("set_window") ? (
        <Button onPress={() => navigation.navigate("BookingWindow", { number: booking.number })}>
          Pick your arrival window
        </Button>
      ) : null}

      {can("pay_deposit") ? (
        // Asked for (`due`): the next thing to do. Not asked for yet: it may still be paid early.
        <Button
          variant={booking.money.deposit_state === "due" && !can("set_window") ? "primary" : "outline"}
          onPress={() => navigation.navigate("BookingDeposit", { number: booking.number })}
        >
          {`Pay the deposit · ${money(booking.money.deposit)}`}
        </Button>
      ) : null}

      {/* A record that is not finished is never out of sight: it can be made or carried on from
          here for as long as the server takes it, after either code too (review r1 #2). */}
      <Records
        role="customer"
        booking={booking}
        receivedAt={receivedAt}
        title={`${booking.product.title} · ${booking.shop.name}`}
        other="the shop"
      />

      {/* The reports and claims on this booking (a fault, the shop's damage claim), each with where it stands. */}
      <ClaimRows ids={booking.claims} role="customer" />

      {request ? (
        <Panel style={{ padding: space.md, gap: space.sm, borderColor: color.brandPanelLine, backgroundColor: color.brandPanel }}>
          <Text fontSize="text-md" fontWeight="font-bold">
            {request.title}
          </Text>
          <Text fontSize="text-sm" tone="body">
            {request.body}
          </Text>
          {request.canAnswer ? (
            <View style={{ flexDirection: "row", gap: space.sm }}>
              <Button
                variant="outline"
                style={{ flex: 1 }}
                loading={answering === "decline"}
                disabled={answering !== null}
                onPress={() => void answer(false)}
              >
                Decline
              </Button>
              <Button
                style={{ flex: 1 }}
                loading={answering === "accept"}
                disabled={answering !== null}
                onPress={() => void answer(true)}
              >
                Accept
              </Button>
            </View>
          ) : null}
        </Panel>
      ) : null}

      <SummaryCard
        title={booking.product.title}
        image={booking.product.cover_image}
        more={moreBadge(booking)}
        lines={[datesLine(booking), `${bookingHow(booking)} · rent ${money(booking.money.rent)}`]}
        // "Where": 16 under the hairline, a 20 pin at 60%, 12 to the shop · area (SemiBold 14/20) over the address.
        footerPadding={16}
        footer={
          <View style={{ flexDirection: "row", gap: 12 }}>
            <MapPinIcon size={20} color={color.textDim} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text fontSize="text-sm" lineHeight={20} fontWeight="font-semibold">
                {[booking.shop.name, booking.shop.locality].filter(Boolean).join(" · ")}
              </Text>
              {where ? (
                <Text fontSize="text-sm" tone="body">
                  {where}
                </Text>
              ) : null}
            </View>
          </View>
        }
      />

      <BookingItems booking={booking} />

      {/* "Section · Timeline": no card (REVIEW b3-02); the header 8 below the section's top, the steps 12 under it. */}
      {rows.length > 0 ? (
        <View style={{ paddingTop: 8, gap: 12 }}>
          <SectionHeader title="Timeline" gutter={false} flush />
          {/* Its own View: the steps are a fragment, and the section's gap would add 12 between them (58 → 70). The
              frame's last step keeps the kit step's 20 under its words (58 high), which the kit Timeline drops. */}
          <View style={{ paddingBottom: 20 }}>
            <Timeline rows={rows} />
          </View>
        </View>
      ) : null}

      {/* ENG-282: the months of a monthly-billed booking, above the payments that paid them. */}
      {isMonthly(booking.money) ? (
        <PaymentSchedule
          money={booking.money}
          side="customer"
          today={todayIst(correctedNow(booking.server_time, receivedAt))}
          onPay={(period) => navigation.navigate("PayPeriod", { number: booking.number, n: period.n })}
          canPay={(period) => canPayPeriod(period, booking)}
        />
      ) : null}

      <PaymentsList booking={booking} amountWeight="bold" />

      {/* ENG-352: the business this booking is billed to, as it was at Book now. */}
      {booking.bill_to ? (
        <Panel style={{ padding: space.md, gap: 2 }}>
          <Text fontSize="text-sm" tone="body">
            Billed to
          </Text>
          <Text fontSize="text-md" fontWeight="font-bold">
            {booking.bill_to.legal_name}
          </Text>
          <Text fontSize="text-sm" tone="body">{`GSTIN ${booking.bill_to.gstin}`}</Text>
        </Panel>
      ) : null}

      {/* "Change time / cancel": local 56 rows padded 16 (not the kit's 24-gutter List row), 16 to the words. */}
      {can("request_window_change") || can("cancel") ? (
        <Panel>
          {can("request_window_change") ? (
            <TouchableOpacity
              accessibilityRole="button"
              activeOpacity={0.7}
              onPress={() => navigation.navigate("BookingWindow", { number: booking.number })}
              style={{
                minHeight: 56,
                flexDirection: "row",
                alignItems: "center",
                gap: 16,
                paddingHorizontal: 16,
              }}
            >
              <ClockIcon size={20} color={color.text} />
              <Text fontSize="text-md" lineHeight={24} style={{ flex: 1 }}>
                Change my arrival time
              </Text>
              <ChevronRightIcon size={20} color={color.textDim} />
            </TouchableOpacity>
          ) : null}
          {can("cancel") ? (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Cancel booking"
              accessibilityHint={cancelQuery.data ? cancelHint(cancelQuery.data, byRenit(booking)) : undefined}
              activeOpacity={0.7}
              onPress={() => cancelSheet.current?.present()}
              style={{
                minHeight: 56,
                flexDirection: "row",
                alignItems: "center",
                gap: 16,
                padding: 16,
                borderTopWidth: can("request_window_change") ? 1 : 0,
                borderTopColor: color.line,
              }}
            >
              <XCircleIcon size={20} color={color.dangerStrong} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text fontSize="text-md" lineHeight={24} fontWeight="font-semibold" style={{ color: color.dangerStrong }}>
                  Cancel booking
                </Text>
                {cancelQuery.data ? (
                  <Text fontSize="text-sm" tone="body">
                    {cancelHint(cancelQuery.data, byRenit(booking))}
                  </Text>
                ) : null}
              </View>
            </TouchableOpacity>
          ) : null}
        </Panel>
      ) : null}

      <GetHelp booking={booking} layout="list" />

      <CancelSheet ref={cancelSheet} number={booking.number} courier={byRenit(booking)} booking={booking} />
    </ScrollView>
  );
}
