import { useBooking } from "@/backend/bookings";
import { BookingLoadError, BookingLoading } from "@/components/booking/parts";
import { useAppActive } from "@/components/booking/use-app-active";
import { useReadAt } from "@/components/booking/use-read-at";
import { SubpageHeader } from "@/components/core";
import { NonScrollableContainer } from "@/components/core/non-scrollable-container";
import { BookingView, bookingLabel, bookingView } from "@/lib/booking";
import { byRenit } from "@/lib/delivery";
import { clockSkewMs } from "@/lib/server-clock";
import { RouteProps } from "@/lib/types";
import { useIsFocused, useRoute } from "@react-navigation/native";
import React, { useEffect } from "react";
import { BookingDetails } from "./booking-details";
import { Confirming } from "./confirming";
import { CourierDayOf } from "./courier-day-of";
import { DayOf } from "./day-of";
import { Outcome } from "./outcome";
import { PayBookingAmount } from "./pay-booking-amount";
import { PayRent } from "./pay-rent";
import { RentalActive } from "./rental-active";

// What `apiError` reads as a failed read that is not a 404 (axios.isAxiosError checks `isAxiosError`).
const SEEDED_LOAD_ERROR = { isAxiosError: true, response: { status: 503 } };

/** The header's words for each view. The number shows from the first screen, so it can be quoted to the desk. */
const TITLE: Record<BookingView, (number: string) => string> = {
  pay_booking_amount: bookingLabel,
  confirming: bookingLabel,
  outcome: () => "Your request",
  pay_rent: bookingLabel,
  day_of: bookingLabel,
  active: () => "Your rental",
  details: bookingLabel,
};

/**
 * One booking, at whatever stage the server says it is in. The screen holds no
 * stage of its own: it reads the booking and draws the view that stage calls
 * for (`bookingView`), so opening it from Book now, from a push, from the
 * Rentals tab or after the app was closed in the middle all show the same thing.
 *
 * While the owner is being asked the booking is read again every 3 seconds, and
 * only while this screen is in front of an active app. It is also read again
 * each time the screen or the app comes back: a payment or an answer may have
 * landed while the customer was away.
 *
 * A request waiting for a closed shop is not read on a timer; it is read once
 * when the shop is due to open, and the ringing rhythm takes over from there.
 *
 * Every time shown or counted down is against the server's clock: the booking's
 * `server_time` and the moment that answer arrived (P3-17).
 */
export default function BookingScreen() {
  const { params } = useRoute<RouteProps<"Booking">>();
  const focused = useIsFocused();
  const active = useAppActive();
  const watching = focused && active;
  const query = useBooking(params.number, watching);
  const booking = query.data;
  const { refetch } = query;

  useEffect(() => {
    if (watching) void refetch();
  }, [watching, refetch]);

  const refresh = async () => (await refetch()).data;
  // Dev-only seed (ENG-431 design fixture 06 2089:33060): the load error as a failed read (503) would draw it. Under a
  // design session the real read 404s, which says "We couldn't find…" instead.
  const loadError = __DEV__ && (params as { design?: { loadError?: boolean } }).design?.loadError;
  const receivedAt = query.dataUpdatedAt;
  useReadAt(
    booking?.ring_state === "waiting_to_open" ? booking.shop.opens_at : null,
    () => void refetch(),
    clockSkewMs(booking?.server_time, receivedAt)
  );

  if (!booking || loadError) {
    return (
      <NonScrollableContainer>
        <SubpageHeader title={bookingLabel(params.number)} />
        {/* 06 2089:33060 draws the lavender disc; the shop's and 13's load errors keep the kit's red one. */}
        {loadError ? (
          <BookingLoadError error={SEEDED_LOAD_ERROR} what="this booking" onRetry={() => void refetch()} tone="brand" />
        ) : query.isError ? (
          <BookingLoadError error={query.error} what="this booking" onRetry={() => void refetch()} tone="brand" />
        ) : (
          <BookingLoading label="Loading your booking" />
        )}
      </NonScrollableContainer>
    );
  }

  const view = bookingView(booking);

  return (
    <NonScrollableContainer>
      <SubpageHeader title={TITLE[view](booking.number)} />
      {view === "pay_booking_amount" ? (
        <PayBookingAmount booking={booking} receivedAt={receivedAt} autoStart={Boolean(params.pay)} refresh={refresh} />
      ) : view === "confirming" ? (
        <Confirming booking={booking} receivedAt={receivedAt} />
      ) : view === "outcome" ? (
        <Outcome booking={booking} />
      ) : view === "pay_rent" ? (
        <PayRent booking={booking} receivedAt={receivedAt} watching={watching} refresh={refresh} />
      ) : view === "day_of" ? (
        // B1: Renit's courier partner carries it, so the two sides never meet.
        byRenit(booking) ? (
          <CourierDayOf booking={booking} receivedAt={receivedAt} />
        ) : (
          <DayOf booking={booking} receivedAt={receivedAt} />
        )
      ) : view === "active" ? (
        <RentalActive booking={booking} receivedAt={receivedAt} />
      ) : (
        <BookingDetails booking={booking} receivedAt={receivedAt} />
      )}
    </NonScrollableContainer>
  );
}
