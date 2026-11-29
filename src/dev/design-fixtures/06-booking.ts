import type { BookingCustomer, MoneyRow } from "@/lib/booking";
import { HELP, NUMBER, SERVER_TIME, booking, photo, session } from "./06-common";
import { ps5Lines } from "./06-rentals";
import type { DevFixture } from "./registry";

// ENG-431 G1: the booking shell (2089:32884, 32972, 33060), pay rent (33096, 33177) and booking details (33282).
// MONEY: no body has a pay page (`pay_now.payment: null`, no `checkout_url`) and no route sets `pay`. Every write these
// screens make (pay-rent, cancel, help) is left unlisted and gets the interceptor's 409; `GET …/cancel/` is unlisted too,
// so the Cancel row has no sub-line (33282 draws none).

const PS5 = photo(require("@/dev/assets/04-cart-dates/ps5-fifa.png"));
const META_VR = photo(require("@/dev/assets/04-cart-dates/meta-vr-glasses.png"));

/** Tomorrow 9:00 am IST and now, from one clock: the confirming copy says "tomorrow" against `server_time` (05's 32490). */
const tomorrowNine = () => {
  const now = Date.now();
  const ist = new Date(now + 5.5 * 3600_000);
  const opens = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + 1, 3, 30));
  return { now: new Date(now).toISOString(), opens: opens.toISOString() };
};

const READ = (number: string) => `GET /api/bookings/${number}/`;
const stage = (body: BookingCustomer, design?: object, more: Record<string, unknown> = {}): DevFixture => ({
  route: "Booking",
  // Never `pay`: that would start the pay page on arrival (autoStart).
  params: { number: body.number, ...(design ? { design } : {}) },
  responses: { [READ(body.number)]: body, "GET /api/help/": HELP, ...more },
  session,
});

// ---- Confirming (05 bodies; `confirming.tsx` is not ENG-431's, Decision 1) --------------------------------------------

const closed = tomorrowNine();

// ---- Pay rent ------------------------------------------------------------------------------------------------------

// Thu 22 Oct: accepted, server clock 4:51:14 pm IST, rent due 5:20 pm, so the still countdown reads "28:46 left".
const ACCEPTED_AT = "2026-10-22T11:21:14Z";
const RENT_DUE = "2026-10-22T11:50:00Z";
const accepted = (over: Partial<BookingCustomer> = {}, money: Partial<BookingCustomer["money"]> = {}) =>
  booking(
    {
      stage: "accepted",
      ring_state: "",
      server_time: ACCEPTED_AT,
      can: ["cancel", "get_help"],
      pay_now: { purpose: "rent", amount: "1551.00", deposit_part: "0.00", due_at: RENT_DUE, payment: null },
      ...over,
    },
    { booking_amount_state: "paid", rent_due_at: RENT_DUE, deposit_ask_at: "2026-10-23T02:30:00Z", ...money }
  );

// GameZone's basket: PS5 with FIFA and the speaker accepted, the Meta VR Glasses left out (and still in the cart).
const PS5_NUMBER = "RN-24907";
const basket = accepted(
  {
    number: PS5_NUMBER,
    product: { name: "ps5-fifa-gamezone", title: "PS5 with FIFA + 1 more", cover_image: PS5 },
    shop: { ...booking().shop, name: "GameZone Rentals", locality: "HSR Layout" },
    first_day: "2026-10-31",
    last_day: "2026-11-02",
    lines: ps5Lines,
    pay_now: { purpose: "rent", amount: "3351.00", deposit_part: "0.00", due_at: RENT_DUE, payment: null },
  },
  { rent: "3450.00", total: "3450.00", pay_after_accept: "3351.00", deposit: "8000.00", deposit_ask_at: "2026-10-30T02:30:00Z" }
);
// `LeftOutRow` says "Still in your cart" only when the cart (read only) has the left-out line's listing.
const CART = {
  count: 1,
  cards: [
    {
      shop: { key: "gamezone_rentals", name: "GameZone Rentals", locality: "HSR Layout", delivers: false, verified: true },
      warning: null,
      lines: [
        {
          product: { name: "meta-vr-glasses-gamezone", title: "Meta VR Glasses", cover_image: META_VR, rate: "450.00", deposit: "4000.00" },
          warning: null,
          booking: null,
          added_at: "2026-10-22T10:00:00Z",
        },
      ],
    },
  ],
};

// ---- Booking details -----------------------------------------------------------------------------------------------

const paid = (id: string, what: MoneyRow["what"], amount: string, at: string): MoneyRow => ({
  id,
  kind: "payment",
  what,
  amount,
  status: "paid",
  text: "UPI asha@okhdfc",
  expected_days_min: null,
  expected_days_max: null,
  expected_by: null,
  at,
});
const BOOKED = SERVER_TIME; // Thu 22 Oct, 4:50 pm
const RENT_PAID = "2026-10-22T11:32:00Z"; // Thu 22 Oct, 5:02 pm
const DEPOSIT_PAID = "2026-10-23T12:40:00Z"; // Fri 23 Oct, 6:10 pm
const ready = booking(
  {
    stage: "ready",
    ring_state: "",
    shop: { ...booking().shop, address: "12, 4th Cross, HAL 2nd Stage" },
    window: { start: "2026-10-24T04:30:00Z", end: "2026-10-24T05:30:00Z" },
    return_by: "2026-10-26T14:30:00Z", // Mon 26 Oct, 8:00 pm
    payments: [
      paid("pay-1", "booking_amount", "99.00", BOOKED),
      paid("pay-2", "rent", "1551.00", RENT_PAID),
      paid("pay-3", "deposit", "3000.00", DEPOSIT_PAID),
    ],
    timeline: [
      { event: "booked", label: "Booked", at: BOOKED, by: "customer" },
      { event: "rent_paid", label: "Rent paid", at: RENT_PAID, by: "customer" },
      { event: "deposit_paid", label: "Deposit paid", at: DEPOSIT_PAID, by: "customer" },
    ],
    // Opened from the day-of after recording: the customer's handover set is in, so no record card (not in the frame).
    captures: { handover: { mine: true, theirs: false }, return: { mine: false, theirs: false } },
    can: ["request_window_change", "cancel", "get_help"],
    server_time: "2026-10-24T03:30:00Z", // Sat 24 Oct, 9:00 am
  },
  { booking_amount_state: "moved", deposit_state: "paid" }
);
const details = (design?: object): DevFixture => ({
  route: "BookingDetails",
  params: { number: NUMBER, ...(design ? { design } : {}) },
  responses: { [READ(NUMBER)]: ready, "GET /api/help/": HELP },
  session,
});

/** Design fixtures for Figma section 06, the booking shell, pay rent and booking details (ENG-431 G1). */
export const fixtures: Record<string, DevFixture> = {
  // booking · Asking the owner (ringing): the 05 body without the push seed (Decision 1: the 05 layout wins).
  "2089:32884": stage(booking()),
  // booking · Shop closed, asked at opening: 9:00 am tomorrow by the server's clock (05's 32490 body).
  "2089:32972": stage(
    booking({
      ring_state: "waiting_to_open",
      is_open: false,
      shop: { ...booking().shop, opens_at: closed.opens },
      server_time: closed.now,
    })
  ),
  // booking · Load error: seeded as a failed (503) read; the kit's danger disc stays (Decision 5).
  "2089:33060": stage(booking(), { loadError: true }),
  // booking-pay-rent · Accepted: ₹1,551 by 5:20 pm, the countdown held at 28:46.
  "2089:33096": stage(accepted(), { still: true }),
  // booking-pay-rent · Partial accept: 2 of 3, ₹3,351; the cart says the Meta VR Glasses is still in it.
  "2089:33177": stage(basket, { still: true }, { "GET /api/cart/": CART }),
  // The rest of the page under the bar (Shop answer's end, price panel, notice, Get help).
  "2089:33177.s400": stage(basket, { still: true, scrollY: 400 }, { "GET /api/cart/": CART }),
  // booking-details-route · Ready (opened from day-of).
  "2089:33282": details(),
  "2089:33282.s440": details({ scrollY: 440 }),
};
