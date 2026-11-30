import type { BookingCustomer } from "@/lib/booking";
import type { MyDetailsResponse } from "@/lib/my-details";
import { Image } from "react-native";
import { booking as customerBooking } from "./05-booking";
import type { DevFixture } from "./registry";

// ENG-430 G1: review and book (2089:26998, 27091, 27180, 27264, 27349, 27469) and the booking window (2089:34317, 34379,
// 34444). Every write these screens make (book, window, window-change, cart) is left unlisted, so the interceptor
// answers it 409. The one write-method key listed is `POST …/bookings/quote/`, which prices and writes nothing
// (backend/bookings.ts). No booking body has a pay page (`pay_now: null`) or a `checkout_url`.

// `?.`: jest maps images to a stub that resolveAssetSource cannot resolve.
const photo = (asset: number) => Image.resolveAssetSource(asset)?.uri ?? "";
// The 05 speaker is the 04 photo (checked side by side against 27091 and 27349). The wireless mic has no photo: the
// frames draw its Thumb as a plain #F2F2F2 tile.
const SPEAKER = photo(require("@/dev/assets/04-cart-dates/bluetooth-speaker.png"));

// The renter. Not a merchant (the person ID check), not billing as a business (Bill to stays hidden), and
// `firebase_uid` empty keeps chat's Firestore off.
const rohan: MyDetailsResponse = {
  username: "rohan_iyer",
  firebase_uid: "",
  email: "rohan.iyer@gmail.com",
  first_name: "Rohan",
  last_name: "Iyer",
  phone: "+91 98860 24831",
  country: "IN",
  image: null,
  addresses: [],
  business_name: null,
  account_type: "user",
  merchant_approval_status: null,
  coordinates: { lat: 12.9716, long: 77.6412 },
  timezone: "Asia/Kolkata",
  email_verified: true,
  phone_verified: true,
  business_verified: false,
  currency: "INR",
  bills_to_business: false,
  billing_as_business: false,
};
const session = { user: rohan };

// ---- Review and book -------------------------------------------------------------------------------------------------

const DATES = { first_day: "2026-10-24", last_day: "2026-10-26" };
const SHOP = "SkyHire Rentals";
const speaker = { name: "bluetooth-speaker-skyhire", title: "Bluetooth speaker", cover_image: SPEAKER, shop_name: SHOP };
const mic = { name: "wireless-mic-skyhire", title: "Wireless mic", cover_image: null, shop_name: SHOP };

/** Tomorrow 9:00 am IST, from the device clock: `morningNotice` and the pay step say "tomorrow" against `new Date()`. */
const tomorrowNineIst = () => {
  const ist = new Date(Date.now() + 5.5 * 3600_000);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + 1, 3, 30)).toISOString();
};

/** One quote body: 3 days × ₹550, GST inside the rent, Renit's ₹59 fee waived, ₹99 now, ₹3,000 deposit due Sat 24 Oct. */
export const quote = (over: object = {}) => ({
  product: speaker.name,
  ...DATES,
  days: 3,
  delivery_mode: "pickup",
  rate: "550.00",
  rent: "1650.00",
  plan: { unit: "day", price: "550.00", min: 3 },
  min_days: 3,
  delivery: { status: "not_asked", fee: "0.00", distance_km: null, offer_pickup: true },
  fee_shown: "59.00",
  fee_charged: "0.00",
  fee_gst: "0.00",
  rent_gst: "251.69",
  gst_rate: "18",
  total: "1650.00",
  pay_now: "99.00",
  pay_after_accept: "1551.00",
  rent_pay_minutes: 30,
  ring_minutes: 10,
  cancel: { free_hours: 24, grace_minutes: 30, grace: false, day_rent: "550.00" },
  deposit: { amount: "3000.00", with_rent: false, due_on: "2026-10-24", refundable: true },
  units_free: 1,
  shop: { is_open: true, opens_at: null, book_for_morning: false, hours_first_day: null },
  id_check: { needed: "none", passed: null },
  terms: { version: "2026-10", url: "https://simplyrenit.com/terms/", accepted: false },
  can_book: true,
  blockers: [],
  ...over,
});

export const review = (params: object, body: object, design: object = { ticked: true }): DevFixture => ({
  route: "ReviewAndBook",
  params: { item: speaker, ...DATES, delivery_mode: "pickup", ...params, design },
  responses: { "POST /api/bookings/quote/": body },
  session,
});

const single = review({}, quote());
const ID_NEEDED = { id_check: { needed: "id_and_match", passed: false } };
const idCheck = review({}, quote(ID_NEEDED));

/**
 * The ID check card with the customer's KYC status read (2186:31869, 31960): no case open (`none`) and the reason the last
 * check ended, which `idCheckCopy` words. A read only; the card's button is never tapped.
 */
const idCheckAfter = (reason_code: string, scrollY?: number): DevFixture => {
  const fixture = review({}, quote(ID_NEEDED), scrollY === undefined ? { ticked: true } : { ticked: true, scrollY });
  return {
    ...fixture,
    responses: {
      ...fixture.responses,
      "GET /kyc/merchant/status/": {
        kyc_status: "none",
        case_ref: null,
        business_verified: false,
        business_verified_at: null,
        reason_code,
        next_action: { type: "start" },
        updated_at: "2026-10-20T06:30:00Z",
        verified_at: null,
        valid_until: null,
        valid_months: 12,
        can_reverify: false,
        ...(reason_code === "kyc_expired" ? { expired_at: "2026-10-20T06:30:00Z" } : {}),
      },
    },
  };
};

// The card: the speaker and the wireless mic from SkyHire, one item from BeatBox left in the cart. `rate` is the sum of
// the day rates (the late-day line's ₹750).
const cardQuote = (micBlockers: string[]) =>
  quote({
    rate: "750.00",
    rent: "2250.00",
    rent_gst: "343.22",
    total: "2250.00",
    pay_after_accept: "2151.00",
    cancel: { free_hours: 24, grace_minutes: 30, grace: false, day_rent: "750.00" },
    deposit: { amount: "3500.00", with_rent: false, due_on: "2026-10-24", refundable: true },
    lines: [
      { product: speaker.name, n: 1, rate: "550.00", rent: "1650.00", deposit: "3000.00", units_free: 1, blockers: [] },
      {
        product: mic.name,
        n: 1,
        rate: "200.00",
        rent: "600.00",
        deposit: "500.00",
        units_free: micBlockers.length ? 0 : 1,
        blockers: micBlockers,
      },
    ],
  });
const CARD = { lines: [speaker, mic], from_cart: true, others: { items: 1, shops: ["BeatBox Rentals"] } };
const card = review(CARD, cardQuote([]));

// ---- Booking window --------------------------------------------------------------------------------------------------

// The "Thu 22 Oct, 4:50 pm" world (plan, Fixture files): a fixed server clock, two days before the first day.
const SERVER_TIME = "2026-10-22T11:20:00Z";
const WINDOW_DAY = "2026-10-24";
/** Sat 24 Oct, `hour`:00 IST as UTC. */
const at = (hour: number) => new Date(Date.UTC(2026, 9, 24, hour - 5, -30)).toISOString();
// 10:00 am to 8:00 pm: the shop's hours on the first day, one-hour windows.
const windows = (earlyFrom: string | null = null) =>
  Array.from({ length: 10 }, (_, i) => ({
    start: at(10 + i),
    end: at(11 + i),
    ...(earlyFrom && i === 0 ? { early_from: earlyFrom } : {}),
  }));

// The whole customer body (05-booking's), not just the fields the window screen reads: under a design session the
// Booking screen a previous fixture opened stays in the stack, reads this same `GET …/RN-24831/` and needs every list.
const booking = (over: Partial<BookingCustomer> = {}) =>
  customerBooking({ stage: "confirmed", ring_state: "", payments: [], can: [], ...over });

const windowFixture = (body: object, slots: object[], picked?: string): DevFixture => ({
  route: "BookingWindow",
  params: { number: "RN-24831", ...(picked ? { design: { picked } } : {}) },
  responses: {
    "GET /api/bookings/RN-24831/": body,
    "GET /api/bookings/RN-24831/windows/": { day: WINDOW_DAY, windows: slots },
  },
  session,
});

/** Design fixtures for Figma section 05, review and book and the booking window (ENG-430 G1), keyed by frame id. */
export const fixtures: Record<string, DevFixture> = {
  // review-and-book · top: one item, self pickup, the box ticked (`design.ticked`) so Book now is live.
  "2089:27091": single,
  // review-and-book · full scroll: the same screen; `.s560` is the strip from content 734 to the end (plan, F+crops).
  "2089:26998": single,
  "2089:26998.s560": review({}, quote(), { ticked: true, scrollY: 560 }),
  // review-and-book · ID check needed: the item needs the ID match and no check has passed; the KYC status read is a
  // 404 (unlisted), so the card asks to start one. Book now stays off for the ID check.
  "2089:27180": idCheck,
  // The 1473pt body scrolls at most 851 (1473 − 622): `.s500` covers content 734–1122, `.s851` 1122 to the end.
  "2089:27180.s500": review({}, quote(ID_NEEDED), { ticked: true, scrollY: 500 }),
  "2089:27180.s851": review({}, quote(ID_NEEDED), { ticked: true, scrollY: 851 }),
  // The same screen after a check ran out (ENG-446) or was withdrawn by a reviewer (ENG-447). Only the ID card's words
  // differ from 27180, so each has its first screen and the `.s851` strip that holds the card (content y 1141).
  "2186:31869": idCheckAfter("kyc_expired"),
  "2186:31869.s851": idCheckAfter("kyc_expired", 851),
  "2186:31960": idCheckAfter("other"),
  "2186:31960.s851": idCheckAfter("other", 851),
  // review-and-book · shop closed (morning): SkyHire is closed and is asked at 9:00 am tomorrow.
  "2089:27264": review(
    {},
    quote({ shop: { is_open: false, opens_at: tomorrowNineIst(), book_for_morning: true, hours_first_day: null } })
  ),
  // review-and-book-card · 2 items: the speaker and the mic from the cart, both free.
  "2089:27349": card,
  "2089:27349.s500": review(CARD, cardQuote([]), { ticked: true, scrollY: 500 }),
  "2089:27349.s980": review(CARD, cardQuote([]), { ticked: true, scrollY: 980 }),
  // review-and-book-card · item just booked: the quote's mic line has no unit free, so it says "Just booked by someone
  // else" and the bar's way on is to leave it in the cart.
  "2089:27469": review(CARD, cardQuote(["no_unit_free"])),

  // booking-window · pickup, time picked: 10:00 – 11:00 am picked (`design.picked`).
  "2089:34317": windowFixture(booking(), windows(), at(10)),
  // booking-window · courier, OK if early: Renit's courier, the 10:00 slot's rider may come from 9:00 am; unticked.
  "2089:34379": windowFixture(
    booking({ delivery_mode: "owner_delivery", delivered_by: "renit" }),
    windows(at(9)),
    at(10)
  ),
  // booking-window · no times left.
  "2089:34444": windowFixture(booking(), []),
};
