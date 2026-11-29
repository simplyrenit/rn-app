import type { BookingCustomer, BookingLine } from "@/lib/booking";
import { HELP, booking, photo, session } from "./07-common";
import type { DevFixture } from "./registry";

// ENG-432 G2: the customer's fault report (07 2089:33572, 21997, 33643, 33745) and its confirm sheet (34057). Every body
// is `stage: "out"`, a self pickup from the shop, so the camera keeps no place rule. MONEY: `pay_now: null`, no
// `checkout_url`, no route sets `pay`. Nothing here lists a write: the report's `claims` POST and the photo uploads get
// the interceptor's 409. Never tap "Send to Renit" on a device. Clocks are IST (UTC+5:30); every body sets `server_time`.

// The frames' photo and thumbs are the 04 speaker (the same photo, cropped to fill).
const SPEAKER = photo(require("@/dev/assets/04-cart-dates/bluetooth-speaker.png"));

// Handed over Sat 24 Oct, 10:42 am, so a fault can be reported until Sun 25 Oct, 10:42 am.
const UNTIL = "2026-10-25T05:12:00Z";
/** Sun 25 Oct, 9:00 am: before the deadline. */
const BEFORE = "2026-10-25T03:30:00Z";
/** Sun 25 Oct, 12:00 pm: after it. */
const AFTER = "2026-10-25T06:30:00Z";

const OUT: Partial<BookingCustomer> = {
  stage: "out",
  ring_state: "",
  can: ["report_fault", "get_help"],
  report_fault_until: UNTIL,
  server_time: BEFORE,
};

const read = (number: string) => `GET /api/bookings/${number}/`;
const fault = (body: BookingCustomer, params: object = {}): DevFixture => ({
  route: "BookingFault",
  params: { number: body.number, ...params },
  responses: { [read(body.number)]: body, "GET /api/help/": HELP },
  session,
});

// ---- 33572 / 21997 / 34057: one item, the speaker from SkyHire ---------------------------------------------------

const single = booking(OUT);
const FILLED = {
  statement: "It won't switch on. The power button does nothing, even after charging it overnight.",
  photos: [SPEAKER, SPEAKER],
};

// ---- 33745: the 24 hours have passed -----------------------------------------------------------------------------

// `faultBlocked` reads "The 24 hours … have passed" only when `report_fault` is gone, no claim is open, the stage is
// still `out` and the deadline is behind the clock.
const late = booking({ ...OUT, can: ["get_help"], claim_open: false, server_time: AFTER });

// ---- 33643: a basket of three from Lens Lane, the lens ticked Not here at the handover --------------------------

const line = (id: number, title: string, rent: string, deposit: string): BookingLine => ({
  id,
  n: id,
  ref: `RN-24840·${id}`,
  product: { name: title.toLowerCase().replace(/ /g, "-"), title, cover_image: SPEAKER },
  rent,
  deposit,
  state: "live",
});
const basket = booking({
  ...OUT,
  number: "RN-24840",
  product: { name: "sony-a7-iii-kit", title: "Sony A7 III kit", cover_image: SPEAKER },
  shop: {
    name: "Lens Lane",
    locality: "Indiranagar",
    hours_first_day: { open: "10:00", close: "20:00" },
    hours_last_day: { open: "10:00", close: "20:00" },
    opens_at: null,
    address: null,
    coordinates: null,
  },
  // "How Renit decides" names the lens's rent (up to ₹1,350) and its ₹5,000 deposit share.
  lines: [
    line(1, "Sony A7 III body", "2400.00", "15000.00"),
    line(2, "Sony FE 24–70 mm lens", "1350.00", "5000.00"),
    line(3, "Rode VideoMic GO", "450.00", "2000.00"),
  ],
});
// `lines: [2]` is the real route param (the handover's Not here tick): it picks the lens and "Didn't receive this".
const BASKET = {
  lines: [2],
  design: { statement: "The lens was not in the bag when the rider handed it over.", photos: [SPEAKER] },
};

// 21997's body ends 70 below the bar's top, 33643's 556: each crop is the page scrolled to its end.
export const fixtures: Record<string, DevFixture> = {
  "2089:33572": fault(single),
  "2089:21997": fault(single, { design: FILLED }),
  "2089:21997.s70": fault(single, { design: { ...FILLED, scrollY: 70 } }),
  "2089:33643": fault(basket, BASKET),
  "2089:33643.s556": fault(basket, { ...BASKET, design: { ...BASKET.design, scrollY: 556 } }),
  // The emulator's taller viewport stops the page at about 505.
  "2089:33643.s505": fault(basket, { ...BASKET, design: { ...BASKET.design, scrollY: 505 } }),
  "2089:33745": fault(late),
  "2089:34057": fault(single, { design: { ...FILLED, confirm: true } }),
};
