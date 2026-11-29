import type { BookingCustomer, BookingLine } from "@/lib/booking";
import { HELP, booking, photo, session } from "./06-common";
import type { DevFixture } from "./registry";

// ENG-431 G2: the day of the handover for a pickup or a shop's own delivery (06 2089:35767, 35891, 35964, 36101) and its
// two sheets (36633, 36742, 36846). Every body is `stage: "ready"` (bookingView → day_of). MONEY: `pay_now: null`, no
// `checkout_url`, no route sets `pay`. Nothing here lists a write: the status taps, ticks (`received/`), help requests,
// captures and reports all get the interceptor's 409. The calls and Maps are real links: never tap them on a device.
// Clocks are IST (UTC+5:30), and every body sets `server_time`, which the day-of clock runs from.

const SPEAKER = photo(require("@/dev/assets/04-cart-dates/bluetooth-speaker.png"));
const PS5 = photo(require("@/dev/assets/04-cart-dates/ps5-fifa.png"));
const META_VR = photo(require("@/dev/assets/04-cart-dates/meta-vr-glasses.png"));

// What every frame's rows need (plan, "Fields every G2 fixture needs"): the taps, the no-show row, "Not as described?"
// and Get help. `cancel` is not drawn on the day-of screen.
const CAN = ["set_status", "no_show", "refuse_at_door", "get_help"];
const READY: Partial<BookingCustomer> = { stage: "ready", ring_state: "", can: CAN };
const CALL = "+91 80 4718 2290";
const NONE = { mine: false, theirs: false };

const read = (number: string) => `GET /api/bookings/${number}/`;
const dayOf = (body: BookingCustomer, design?: object): DevFixture => ({
  route: "Booking",
  // Never `pay`: that would start a pay page on arrival.
  params: { number: body.number, ...(design ? { design } : {}) },
  // No captures on the server and nothing on this phone, so the record is at `start` and its cards draw nothing. The
  // shot list and captures reads 404 under the session, which the record card does not draw.
  responses: { [read(body.number)]: body, "GET /api/help/": HELP },
  session,
});

// ---- 35767 / 35891: pickup from SkyHire, calls open ----------------------------------------------------------------

/** Sat 24 Oct, 9:45 am: after the calls opened (8:00), before the no-show row opens (11:30). */
const pickup = booking({
  ...READY,
  shop: {
    name: "SkyHire Rentals",
    locality: "Indiranagar",
    hours_first_day: { open: "10:00", close: "20:00" },
    hours_last_day: { open: "10:00", close: "20:00" },
    opens_at: null,
    address: "12, 4th Cross, HAL 2nd Stage, Indiranagar",
    // Any pin: it only makes the "Open in Maps" tile (the code's grey tile, not a map).
    coordinates: { lat: 12.9719, long: 77.6412 },
  },
  window: { start: "2026-10-24T04:30:00Z", end: "2026-10-24T05:30:00Z" },
  id_match_required: true,
  day: {
    call_number: CALL,
    call_from: "2026-10-24T02:30:00Z",
    my_status: "on_my_way",
    my_status_at: "2026-10-24T04:05:00Z",
    their_status: "i_am_here",
    their_status_at: "2026-10-24T04:10:00Z",
    no_show_from: "2026-10-24T06:00:00Z",
    handover_code: "482915",
  },
  captures: { handover: NONE, return: NONE },
  server_time: "2026-10-24T04:15:00Z",
});

// ---- 35964 / 36846: a basket of three from GameZone, one ticked ------------------------------------------------------

const line = (id: number, title: string, cover_image: string, rent: string, deposit: string): BookingLine => ({
  id,
  n: id,
  ref: `RN-24921·${id}`,
  product: { name: title.toLowerCase().replace(/ /g, "-"), title, cover_image },
  rent,
  deposit,
  state: "live",
});
const PS5_LINE = line(1, "PS5 with FIFA", PS5, "1800.00", "5000.00");
// 36846's "Take the rest" names its rent (₹1,350) and deposit share (₹4,000).
const META_LINE = line(2, "Meta VR Glasses", META_VR, "1350.00", "4000.00");
const SPEAKER_LINE = line(3, "Bluetooth speaker", SPEAKER, "1650.00", "3000.00");

/** Sat 24 Oct, 3:55 pm: the calls and ticks opened at 2:00 pm, the window is 4–5 pm, no-show from 5:30 pm. */
const basket = booking({
  ...READY,
  number: "RN-24921",
  product: { name: "ps5-with-fifa", title: "PS5 with FIFA", cover_image: PS5 },
  shop: {
    name: "GameZone Rentals",
    locality: "Koramangala",
    hours_first_day: { open: "10:00", close: "20:00" },
    hours_last_day: { open: "10:00", close: "20:00" },
    opens_at: null,
    address: "45, 1st Main, Koramangala 5th Block",
    coordinates: { lat: 12.9352, long: 77.6245 },
  },
  lines: [PS5_LINE, META_LINE, SPEAKER_LINE],
  window: { start: "2026-10-24T10:30:00Z", end: "2026-10-24T11:30:00Z" },
  day: {
    call_number: CALL,
    call_from: "2026-10-24T08:30:00Z",
    my_status: "i_am_here",
    my_status_at: "2026-10-24T10:22:00Z",
    their_status: "i_am_here",
    their_status_at: "2026-10-24T10:20:00Z",
    no_show_from: "2026-10-24T12:00:00Z",
    handover_code: "615208",
  },
  captures: { handover: NONE, return: NONE },
  server_time: "2026-10-24T10:25:00Z",
});
// Ticks are this phone's only (the body has none): `design.ticks` seeds the first draft, never sent or remembered.
const ONE_TICKED = { [PS5_LINE.id]: "got" as const };

// ---- 36101: Ace Sports delivers tomorrow, before the calls open -----------------------------------------------------

/** Sat 24 Oct, 6:00 pm: the window is Sun 25 Oct 10–11 am, so the taps and Call open at 8:00 am tomorrow. */
const delivery = booking({
  ...READY,
  number: "RN-24877",
  product: { name: "wilson-pro-staff-97", title: "Wilson Pro Staff 97 tennis racket", cover_image: null },
  shop: {
    name: "Ace Sports",
    locality: "Koramangala",
    hours_first_day: { open: "10:00", close: "20:00" },
    hours_last_day: { open: "10:00", close: "20:00" },
    opens_at: null,
    address: null,
    coordinates: null,
  },
  first_day: "2026-10-25",
  last_day: "2026-10-27",
  delivery_mode: "owner_delivery",
  delivered_by: "shop",
  // "Ace Sports brings it to Home" over "Flat 302, Palm Grove, 80 Feet Rd, Koramangala" (`deliveryPlace`: the flat and
  // landmark, the locality left empty so it is not put first).
  delivery_address: {
    id: 1,
    address: "Flat 302, Palm Grove, 80 Feet Rd, Koramangala, Bengaluru",
    address_line_1: "Flat 302, Palm Grove",
    address_line_2: "80 Feet Rd, Koramangala",
    locality: "",
    address_type: "home",
    label: "",
    coordinates: { lat: 12.9352, long: 77.6245 },
  },
  window: { start: "2026-10-25T04:30:00Z", end: "2026-10-25T05:30:00Z" },
  day: {
    call_number: null,
    call_from: "2026-10-25T02:30:00Z",
    my_status: "",
    their_status: "",
    no_show_from: "2026-10-25T06:00:00Z",
    handover_code: "730164",
  },
  captures: { handover: NONE, return: NONE },
  server_time: "2026-10-24T12:30:00Z",
});

/** Design fixtures for Figma section 06, the day-of screens and sheets (ENG-431 G2), keyed by frame id. */
export const fixtures: Record<string, DevFixture> = {
  "2089:35891": dayOf(pickup),
  "2089:35767": dayOf(pickup),
  // Crops of the full scroll: the body above the bar is 628 (738 − 110), its content 1189, so it scrolls to 561.
  "2089:35767.s561": dayOf(pickup, { scrollY: 561 }),
  "2089:35964": dayOf(basket, { ticks: ONE_TICKED }),
  // Content 1445: scrolls to 817.
  "2089:35964.s628": dayOf(basket, { ticks: ONE_TICKED, scrollY: 628 }),
  "2089:35964.s817": dayOf(basket, { ticks: ONE_TICKED, scrollY: 817 }),
  "2089:36101": dayOf(delivery),
  // The sheets over 35891's body. "sent" opens on Request sent: the real POST would be refused (409).
  "2089:36633": dayOf(pickup, { help: "open" }),
  "2089:36742": dayOf(pickup, { help: "sent" }),
  // The Meta VR Glasses' sheet over 35964 with the same tick; calls are open, so "Ask GameZone Rentals" is chosen.
  "2089:36846": dayOf(basket, { ticks: ONE_TICKED, notHere: META_LINE.id }),
};
