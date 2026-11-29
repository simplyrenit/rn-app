import type { BookingCustomer, MoneyRow } from "@/lib/booking";
import type { CancelOutcome } from "@/lib/booking";
import type { MyDetailsResponse } from "@/lib/my-details";
import { Image } from "react-native";
import type { DevFixture } from "./registry";

// ENG-430 G3: the booking stages (2089:24809, 32441, 24858, 32490, 32561, 32636, 32732, 32824) and the deposit
// (2089:34494, 34564, 34623). MONEY: no body has a pay page (`pay_now: null`, no `checkout_url`) and no route sets
// `pay`, so nothing can open a payment. Every write these screens make (cancel, refund, pay-deposit, help) is left
// unlisted and gets the interceptor's 409. The states are the code's real fields (`stage`, `ring_state`, `exit`).

// `?.`: jest maps images to a stub that resolveAssetSource cannot resolve.
const photo = (asset: number) => Image.resolveAssetSource(asset)?.uri ?? "";
// The 05 speaker is the 04 photo (G1 checked it side by side against the 05 Summary cards).
const SPEAKER = photo(require("@/dev/assets/04-cart-dates/bluetooth-speaker.png"));
// 32732's other owner: a 3x crop of the frame's 56pt Thumb (Figwright's plugin did not answer for save_image_fills).
const RETRO_SPEAKER = photo(require("@/dev/assets/05-booking/retro-speaker-beatbox.png"));

// The renter. Not a merchant, not billing as a business, `firebase_uid` empty keeps chat's Firestore off. The viewer
// for distances (lib/distance.ts): BeatBox sits 0.0216° north, which `distanceKm` makes 2.4 km.
const VIEWER = { lat: 12.9716, long: 77.6412 };
const asha: MyDetailsResponse = {
  username: "asha_mehta",
  firebase_uid: "",
  email: "asha.mehta@gmail.com",
  first_name: "Asha",
  last_name: "Mehta",
  phone: "+91 98450 24831",
  country: "IN",
  image: null,
  addresses: [],
  business_name: null,
  account_type: "user",
  merchant_approval_status: null,
  coordinates: VIEWER,
  timezone: "Asia/Kolkata",
  email_verified: true,
  phone_verified: true,
  business_verified: false,
  currency: "INR",
  bills_to_business: false,
  billing_as_business: false,
};
const session = { user: asha };

// The "Thu 22 Oct, 4:50 pm" world (plan, Fixture files): a fixed server clock before the deposit's due time.
const SERVER_TIME = "2026-10-22T11:20:00Z";
const SHOP = "SkyHire Rentals";
const NUMBER = "RN-24831";
const UPI = "UPI asha@okhdfc";

/** Tomorrow 9:00 am IST and now, from one clock: the confirming copy says "tomorrow" against `server_time` (32490). */
const tomorrowNine = () => {
  const now = Date.now();
  const ist = new Date(now + 5.5 * 3600_000);
  const opens = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + 1, 3, 30));
  return { now: new Date(now).toISOString(), opens: opens.toISOString() };
};

const paidNow: MoneyRow = {
  id: "pay-1",
  kind: "payment",
  what: "booking_amount",
  amount: "99.00",
  status: "paid",
  text: UPI,
  expected_days_min: null,
  expected_days_max: null,
  expected_by: null,
  at: SERVER_TIME,
};

/** One customer booking: the speaker from SkyHire, Sat 24 – Mon 26 Oct, self pickup, ₹99 paid by UPI. Also the
 * body of 05-review's window fixtures, so a Booking screen left under them in the stack reads a whole booking. */
export const booking = (over: Partial<BookingCustomer> = {}, money: Partial<BookingCustomer["money"]> = {}): BookingCustomer => ({
  number: NUMBER,
  stage: "ringing",
  ring_state: "ringing",
  exit: "",
  exit_reason: "",
  is_open: true,
  product: { name: "bluetooth-speaker-skyhire", title: "Bluetooth speaker", cover_image: SPEAKER },
  shop: {
    name: SHOP,
    locality: "Indiranagar",
    hours_first_day: { open: "10:00", close: "20:00" },
    hours_last_day: { open: "10:00", close: "20:00" },
    opens_at: null,
    address: null,
    coordinates: null,
  },
  first_day: "2026-10-24",
  last_day: "2026-10-26",
  days: 3,
  delivery_mode: "pickup",
  delivered_by: "shop",
  courier: null,
  distance_km: null,
  delivery_address: null,
  money: {
    rate: "550.00",
    plan: { unit: "day", price: "550.00", min: 3 },
    rent: "1650.00",
    delivery_fee: "0.00",
    fee_shown: "59.00",
    fee_charged: "0.00",
    total: "1650.00",
    booking_amount: "99.00",
    booking_amount_state: "paid",
    booking_amount_refund_days: { min: 3, max: 5 },
    pay_after_accept: "1551.00",
    rent_pay_minutes: 30,
    rent_due_at: null,
    deposit: "3000.00",
    deposit_with_rent: false,
    deposit_state: "not_due",
    deposit_ask_at: null,
    deposit_due_at: "2026-10-24T02:30:00Z",
    deposit_refund_due_at: null,
    late_days: 0,
    late_fee: "0.00",
    damage_deduction: "0.00",
    ...money,
  },
  pay_now: null,
  payments: [paidNow],
  pick_deadline_at: null,
  tried: null,
  cancels_left_today: 3,
  window: null,
  window_request: null,
  return_by: null,
  id_match_required: false,
  day: { call_number: null, call_from: null, my_status: "", their_status: "", no_show_from: null, handover_code: null },
  captures: { handover: { mine: false, theirs: false }, return: { mine: false, theirs: false } },
  claim_open: false,
  claims: [],
  extends: null,
  extensions: [],
  can: ["cancel", "get_help"],
  timeline: [],
  created_at: SERVER_TIME,
  server_time: SERVER_TIME,
  ...over,
});

// Renit's desk, as `helpRowSub` prints it: "Renit's desk: Every day, 8 am to midnight".
const HELP = { desk: { open: "08:00", close: "24:00", is_open_now: true, text: "Every day, 8 am to midnight" }, requests: [] };

const READ = `GET /api/bookings/${NUMBER}/`;
const stage = (body: BookingCustomer, design?: object, more: Record<string, unknown> = {}): DevFixture => ({
  route: "Booking",
  // Never `pay`: that would start the pay page on arrival (autoStart).
  params: { number: NUMBER, ...(design ? { design } : {}) },
  responses: { [READ]: body, "GET /api/help/": HELP, ...more },
  session,
});

const deposit = (body: BookingCustomer, design?: object): DevFixture => ({
  route: "BookingDeposit",
  params: { number: NUMBER, ...(design ? { design } : {}) },
  responses: { [READ]: body, "GET /api/help/": HELP },
  session,
});

// ---- Confirming ------------------------------------------------------------------------------------------------------

const ringing = booking();
// "Cancel request": the ₹99 goes back to the UPI it came from (cancelCopy's words).
const cancelOutcome: CancelOutcome = {
  case: "ringing",
  back: [{ what: "booking_amount", amount: "99.00", text: UPI, expected_days_min: 3, expected_days_max: 5 }],
  kept: [],
  to_owner: "0.00",
  free_until: null,
};
const closed = tomorrowNine();

// ---- Outcome ---------------------------------------------------------------------------------------------------------

/** BeatBox's speaker, 2.4 km from the viewer, ₹600 a day, live booking. */
const beatBox = {
  name: "retro-speaker-beatbox",
  title: "Bluetooth speaker",
  description: "",
  security_deposit: "3000.00",
  category: { title: "Audio", parent: { title: "Electronics" } },
  moderation_labels: [],
  plans: [{ unit: "day", price: "600.00", min: 1 }],
  shop: { name: "BeatBox Rentals", locality: "Indiranagar" },
  live_booking: true,
  can_add_to_cart: true,
  requested: null,
  condition: "excellent",
  rate: "600.00",
  currency: "INR",
  coordinates: { lat: VIEWER.lat + 0.0216, long: VIEWER.long },
  booked: [],
  images: [RETRO_SPEAKER],
  location: "Indiranagar, Bengaluru",
  cover_image: RETRO_SPEAKER,
  brand_name: "",
  model_name: "",
  usage_description: "",
  contact_name: "",
  owner: {
    username: "beatbox_rentals",
    firebase_uid: "",
    first_name: "BeatBox",
    last_name: "Rentals",
    image: null,
    business_name: "BeatBox Rentals",
    business_verified: true,
  },
};
// 6:15 pm IST, after the fixed server clock: the ₹99 still moves.
const PICK_BY = "2026-10-22T12:45:00Z";
const refused = booking({ exit: "refused", exit_reason: "no_unit", pick_deadline_at: PICK_BY, can: ["refund_now", "get_help"] });
const refusedOptions = {
  pick_deadline_at: PICK_BY,
  booking_amount_moves: true,
  other_dates: [
    { first_day: "2026-10-25", last_day: "2026-10-27" },
    { first_day: "2026-10-31", last_day: "2026-11-02" },
  ],
  other_owners: [beatBox],
};
const noAnswer = booking({
  exit: "no_answer",
  tried: { ring: true, second_ring: true, staff_call: true },
  can: ["get_help"],
});
const noOptions = { pick_deadline_at: null, booking_amount_moves: false, other_dates: [], other_owners: [] };
const ALTERNATIVES = `GET /api/bookings/${NUMBER}/alternatives/`;

// ---- Deposit ---------------------------------------------------------------------------------------------------------

// Sat 24 Oct, 10:00 – 11:00 am IST.
const WINDOW = { start: "2026-10-24T04:30:00Z", end: "2026-10-24T05:30:00Z" };
const confirmed = (over: Partial<BookingCustomer> = {}, money: Partial<BookingCustomer["money"]> = {}) =>
  booking({ stage: "confirmed", ring_state: "", can: ["get_help"], window: WINDOW, ...over }, {
    booking_amount_state: "moved",
    rent_due_at: null,
    deposit_state: "due",
    deposit_ask_at: "2026-10-23T02:30:00Z",
    ...money,
  });

/** Design fixtures for Figma section 05, the booking stages and the deposit (ENG-430 G3), keyed by frame id. */
export const fixtures: Record<string, DevFixture> = {
  // booking-pay-amount · pay ₹99: the request waits for the ₹99, the shop is open; no pay page on the booking.
  "2089:24809": stage(booking({ ring_state: "awaiting_payment", payments: [] }, { booking_amount_state: "unpaid" })),
  // booking-pay-amount · pay page hand-off (pending): the words of a payment waiting for the bank (`design.phase`).
  "2089:32441": stage(booking({ ring_state: "awaiting_payment", payments: [] }, { booking_amount_state: "unpaid" }), {
    phase: "pending",
  }),
  // booking-confirming · ringing (notifications off): pushes off by seed, never read from the phone.
  "2089:24858": stage(ringing, { push: "off" }),
  // Content 734 to 771 (Get help's end), which the frame's own bar paints over. iOS max scroll is about 142; Android clamps to about 85.
  "2089:24858.s140": stage(ringing, { push: "off", scrollY: 140 }),
  // booking-confirming · shop closed: asked at 9:00 am tomorrow, by the server's clock.
  "2089:32490": stage(
    booking({
      ring_state: "waiting_to_open",
      is_open: false,
      shop: { ...ringing.shop, opens_at: closed.opens },
      server_time: closed.now,
    })
  ),
  // booking-confirming · cancel limit reached: Renit is phoning the shop and no cancel is left today.
  "2089:32561": stage(booking({ ring_state: "calling", can: ["get_help"], cancels_left_today: 0 })),
  // booking-cancel-sheet · cancel request: the sheet opens once the served outcome is in and measured.
  "2089:32636": stage(ringing, { push: "off", sheet: "cancel" }, { [`GET /api/bookings/${NUMBER}/cancel/`]: { outcome: cancelOutcome } }),
  // booking-outcome · can't do these dates: two other date ranges and BeatBox; the ₹99 moves until 6:15 pm.
  "2089:32732": stage(refused, undefined, { [ALTERNATIVES]: refusedOptions }),
  // The rest of the long page, content 734 to 1050 (Get help's end). iOS max scroll is about 367; Android clamps to about 310.
  "2089:32732.s350": stage(refused, { scrollY: 350 }, { [ALTERNATIVES]: refusedOptions }),
  // booking-outcome · no answer, no options: nothing to offer, so the ₹99 goes back.
  "2089:32824": stage(noAnswer, undefined, { [ALTERNATIVES]: noOptions }),
  // booking-deposit · due: a window is set; due Sat 24 Oct 8:00 am, 39 h after the fixed server clock (not overdue).
  "2089:34494": deposit(confirmed(), { push: "off" }),
  // booking-deposit · window first: no window yet.
  "2089:34564": deposit(confirmed({ window: null })),
  // booking-deposit · paid: the deposit is held and the booking is ready.
  "2089:34623": deposit(confirmed({ stage: "ready" }, { deposit_state: "paid" })),
};
