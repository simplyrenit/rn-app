import { EndEarlySheet, EndEarlySheetHandle } from "@/components/booking/end-early-sheet";
import { GetHelp } from "@/components/booking/get-help";
import { ItemList } from "@/components/booking/items";
import { BottomBar, Notice, Panel } from "@/components/booking/parts";
import { PaymentSchedule } from "@/components/booking/payment-schedule";
import { ClaimRows } from "@/components/claims/claim-rows";
import { Records } from "@/components/capture/record-card";
import { useServerNow } from "@/components/booking/use-server-now";
import { Button, Text } from "@/components/core";
import { LinkRow, RiderContact } from "@/components/handover/parts";
import { canPayPeriod, endingEarlyLine, isMonthly, overdueAlert, overduePeriod } from "@/lib/billing";
import { BookingCustomer, RentPeriod, money, todayIst } from "@/lib/booking";
import { basketActive, isBasket, liveLines, manyItems, rememberedTicks, theItems } from "@/lib/booking-lines";
import { faultRowSub } from "@/lib/claims";
import { activeCopy, bannerTone, ownerAbsentAt, ownerAbsentKey } from "@/lib/day-of";
import { SCREEN_GUTTER, radius, space } from "@/lib/design-tokens";
import { useTheme } from "@/lib/theme";
import { useTypedNavigation } from "@/lib/types";
import { useRoute } from "@react-navigation/native";
import React, { useEffect, useRef } from "react";
import { ScrollView, TouchableOpacity, View } from "react-native";
import { ClockIcon, LockClosedIcon } from "react-native-heroicons/outline";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQueryClient } from "react-query";

/**
 * BK-20, "Your rental": the booking is `out`. When it is due back, what a late
 * day costs (and what being late has cost so far, N11), extending, the deposit
 * Renit holds, and the way into the return.
 *
 * The customer's handover record is still taken after the code, so it can be
 * made or finished from here (review r1 #2): the shop may have typed the code
 * while the customer was still shooting. Once "Owner did not come" is reported,
 * the late-day line gives way to what was reported (review r1 #11).
 *
 * A monthly-billed booking (ENG-282) also shows its months under the return-by card, each due month opening Rent due.
 * While a month is overdue an alert says when the rental ends, above the card, and the bar pays it; "End the rental
 * early" opens its sheet when the server offers it.
 */
export function RentalActive({ booking, receivedAt }: { booking: BookingCustomer; receivedAt: number }) {
  const navigation = useTypedNavigation();
  const { color } = useTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const now = useServerNow(booking.server_time, receivedAt);
  const { number } = booking;
  const absentAt = ownerAbsentAt(booking, queryClient.getQueryData<string>(ownerAbsentKey(number)));
  const copy = basketActive(booking, activeCopy(booking, absentAt, now));
  const can = (action: string) => booking.can.includes(action);
  const basket = isBasket(booking);
  const items = liveLines(booking).length;
  // CT-45c: items ticked Not here at the handover (this run of the app) are reported from here, the first place they can be.
  // Renit files that report itself once the code is typed (ENG-337): an item its claim names is under Reports and claims.
  const notHere = can("report_fault")
    ? liveLines(booking).filter((line) => !line.claim && rememberedTicks(number)?.received.not_here.includes(line.id))
    : [];
  const late = copy.late.tone === "warning";
  const extension = booking.extensions?.[booking.extensions.length - 1] ?? null;
  const endSheet = useRef<EndEarlySheetHandle>(null);
  const route = useRoute();
  // Dev only (design fixtures 07 2089:22073, 29135, 29262): open the end-early sheet once, on its quote or, with
  // "failed", on the failed quote. A release build constant-folds `__DEV__` and never reads the seed.
  const endEarlySeed = __DEV__ ? (route.params as { design?: { endEarly?: true | "failed" } } | undefined)?.design?.endEarly : undefined;
  useEffect(() => {
    if (!endEarlySeed) return;
    // The repo's seeded-sheet delay: the modal host is mounted by then.
    const timer = setTimeout(() => endSheet.current?.present({ failed: endEarlySeed === "failed" }), 300);
    return () => clearTimeout(timer);
  }, [endEarlySeed]);
  const today = todayIst(now);
  const monthly = isMonthly(booking.money);
  const overdue = monthly ? overduePeriod(booking.money) : null;
  const alert = overdue ? overdueAlert(overdue, booking.product.title, booking.money.rate) : null;
  // Paid from here only when it is this booking's own month and the server offers it (`canPayPeriod`).
  const payOverdue = overdue !== null && canPayPeriod(overdue, booking);
  const canPay = (period: RentPeriod) => canPayPeriod(period, booking);
  // Monthly: the notice while inside the minimum, else nothing (the months after are simply not charged).
  const ending = monthly ? endingEarlyLine(booking.money, today) : "Returning early gives no refund.";
  const payMonth = (period: RentPeriod) => navigation.navigate("PayPeriod", { number, n: period.n });

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: SCREEN_GUTTER, paddingTop: space.sm, paddingBottom: insets.bottom + space.lg, gap: space.md }}
      >
        <View style={{ gap: 2 }}>
          <Text role="screenTitle" accessibilityRole="header">
            {copy.title}
          </Text>
          <Text fontSize="text-md" tone="body">
            {copy.sub}
          </Text>
        </View>

        {/* B1: what Renit's desk says about the courier's return leg (a delay, a rider changed). */}
        {booking.courier?.banner ? (
          <Notice tone={bannerTone(booking.courier.banner)} icon="clock" title={booking.courier.banner.title}>
            {booking.courier.banner.body}
          </Notice>
        ) : null}
        {/* ENG-414: the return push lands here, so the rider's call and tracker show without a tap to Return. */}
        <RiderContact rider={booking.courier?.rider} />

        {overdue && alert ? (
          <TouchableOpacity
            accessibilityRole={payOverdue ? "button" : undefined}
            accessibilityHint={payOverdue ? "Opens Rent due" : undefined}
            activeOpacity={0.8}
            disabled={!payOverdue}
            onPress={() => payMonth(overdue)}
          >
            <Notice tone="danger" icon="warning" title={alert.title}>
              {alert.body}
            </Notice>
          </TouchableOpacity>
        ) : null}

        <View
          accessible
          accessibilityLabel={`${copy.returnBy ?? "Rental active"}. ${copy.late.text}`}
          style={{
            flexDirection: "row",
            gap: space.md,
            padding: space.md,
            borderRadius: radius.card,
            borderWidth: 1,
            borderColor: late ? color.warning : color.brandPanelLine,
            backgroundColor: late ? color.warningWash : color.brandPanel,
          }}
        >
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: radius.full,
              backgroundColor: color.surface,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <ClockIcon size={20} color={late ? color.warning : color.brandText} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text fontSize="text-md" fontWeight="font-bold">
              {copy.returnBy ?? "Rental active"}
            </Text>
            <Text fontSize="text-sm" tone="body">
              {copy.late.text}
            </Text>
          </View>
        </View>

        {monthly ? <PaymentSchedule money={booking.money} side="customer" today={today} onPay={payMonth} canPay={canPay} /> : null}

        {notHere.length ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityHint="Opens the problem report"
            activeOpacity={0.8}
            onPress={() => navigation.navigate("BookingFault", { number, lines: notHere.map((line) => line.id) })}
          >
            <Notice tone="warning" icon="warning" title={`Report ${theItems(notHere)}`}>
              {`You said ${notHere.length === 1 ? "it wasn't" : "they weren't"} there at the handover. Report within 24 hours, with a photo: Renit can refund up to the rent of what is missing.`}
            </Notice>
          </TouchableOpacity>
        ) : null}

        <ItemList booking={booking} title={`Items (${items})`} />

        <Records
          role="customer"
          moments={["handover"]}
          booking={booking}
          receivedAt={receivedAt}
          title={`${booking.product.title} · ${booking.shop.name}`}
          other="the shop"
        />

        {extension ? (
          <Notice tone="brand" icon="clock">
            {`You asked to extend this rental (${extension}). Open it from your rentals to see where it stands.`}
          </Notice>
        ) : null}

        {/* A fault report, a "not as described" report, a damage claim: each opens with where it stands. */}
        <ClaimRows ids={booking.claims} role="customer" />

        <Panel>
          {can("extend") ? (
            <LinkRow
              title={monthly ? "Extend by a month" : "Extend this rental"}
              sub={
                monthly
                  ? "Adds a month to the schedule. The shop has to accept."
                  : manyItems(booking)
                    ? `Adds days to all ${items} items. The shop has to accept.`
                    : "A new booking for the days after. The shop has to accept."
              }
              onPress={() => navigation.navigate("BookingExtend", { number })}
            />
          ) : null}
          {/* BK-20: reported within 24 hours of the handover, by the server's clock. */}
          {can("report_fault") ? (
            <LinkRow
              first={!can("extend")}
              title={basket ? "Problem with an item?" : "Something doesn't work?"}
              sub={faultRowSub(booking, now)}
              onPress={() => navigation.navigate("BookingFault", { number })}
            />
          ) : null}
          <LinkRow
            first={!can("extend") && !can("report_fault")}
            title="Booking details"
            sub="The timeline and your payments."
            onPress={() => navigation.navigate("BookingDetails", { number })}
          />
          <GetHelp booking={booking} first={false} />
          {can("end_early") ? (
            <LinkRow first={false} danger title="End the rental early" onPress={() => endSheet.current?.present()} />
          ) : null}
        </Panel>

        {copy.deposit ? (
          <Panel style={{ flexDirection: "row", gap: space.md, padding: space.md }}>
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: radius.full,
                backgroundColor: color.surfaceRaised,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <LockClosedIcon size={20} color={color.textBody} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <View style={{ flexDirection: "row", gap: space.sm }}>
                <Text fontSize="text-md" fontWeight="font-bold" style={{ flex: 1 }}>
                  Deposit
                </Text>
                <Text fontSize="text-md" fontWeight="font-bold">
                  {copy.deposit.amount}
                </Text>
              </View>
              <Text fontSize="text-sm" tone="body">
                {copy.deposit.sub}
              </Text>
            </View>
          </Panel>
        ) : null}

        {ending ? (
          <Text fontSize="text-sm" tone="body">
            {ending}
          </Text>
        ) : null}
      </ScrollView>
      <BottomBar>
        {overdue && payOverdue ? (
          <Button onPress={() => payMonth(overdue)}>{`Pay ${money(overdue.amount)}`}</Button>
        ) : (
          <Button variant="outline" onPress={() => navigation.navigate("BookingReturn", { number })}>
            {copy.button}
          </Button>
        )}
      </BottomBar>
      {monthly ? <EndEarlySheet ref={endSheet} booking={booking} /> : null}
    </View>
  );
}
