import type { BookingsPage } from "@/backend/bookings";
import type { BookingCustomer, BookingLine } from "@/lib/booking";
import { asha, booking, photo, session } from "./06-common";
import type { DevFixture } from "./registry";

// ENG-431 G1: the Rentals tab (2089:30076, 30215, 30339, 30410, 30544). MONEY: every booking keeps `pay_now: null` or
// `pay_now.payment: null`, no `checkout_url`; the tab only reads `GET /api/bookings/`, and the session 404s the rest.

const SPEAKER = photo(require("@/dev/assets/04-cart-dates/bluetooth-speaker.png"));
const PS5 = photo(require("@/dev/assets/04-cart-dates/ps5-fifa.png"));
const BOXING_BAG = photo(require("@/dev/assets/04-cart-dates/boxing-bag.png"));
const META_VR = photo(require("@/dev/assets/04-cart-dates/meta-vr-glasses.png"));
// 08's BrewBox photo (transparent, the same machine the frame draws on the grey tile).
const COFFEE = photo(require("@/dev/assets/shop-thumb-coffee-machine.png"));
// A 3x crop of 2089:30215's 52pt image (Figwright's save_image_fills did not answer, as in 05).
const RACKET = photo(require("@/dev/assets/06/tennis-racket-wilson.png"));

/**
 * Today 5:20 pm IST, from the device clock at module load: `rentals.tsx` prints the PS5's deadline with `byWhen` against
 * the device's now (no server clock on the tab), which drops the day only for today. Reload the module across midnight
 * IST. `byWhen` has no overdue branch, so a run after 5:20 pm still reads "by 5:20 pm".
 */
export const todayAtIst = (hour: number, minute: number) => {
  const ist = new Date(Date.now() + 5.5 * 3600_000);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate(), hour, minute) - 5.5 * 3600_000).toISOString();
};
const PAY_BY = todayAtIst(17, 20);

const shop = (name: string, locality: string) => ({ ...booking().shop, name, locality });
const item = (name: string, title: string, image: string) => ({ name, title, cover_image: image });
const line = (n: number, number: string, product: BookingLine["product"], rent: string, deposit: string, state: BookingLine["state"] = "live"): BookingLine => ({
  id: n,
  n,
  ref: `${number}·${n}`,
  product,
  rent,
  deposit,
  state,
});

// ---- Active ------------------------------------------------------------------------------------------------------------

/** Ready, self pickup at SkyHire, Sat 24 Oct 10:00 – 11:00 am. */
const speakerReady = booking(
  { stage: "ready", ring_state: "", window: { start: "2026-10-24T04:30:00Z", end: "2026-10-24T05:30:00Z" }, product: item("bluetooth-speaker-skyhire", "Bluetooth speaker", SPEAKER) },
  { booking_amount_state: "moved", deposit_state: "paid" }
);

/** Ready, Renit's courier partner brings it from BrewBox. */
const coffeeReady = booking(
  {
    number: "RN-24852",
    stage: "ready",
    ring_state: "",
    product: item("coffee-machine-brewbox", "Coffee machine", COFFEE),
    shop: shop("BrewBox Rentals", "Koramangala"),
    first_day: "2026-10-24",
    last_day: "2026-10-27",
    days: 4,
    delivery_mode: "owner_delivery",
    delivered_by: "renit",
    window: { start: "2026-10-24T04:30:00Z", end: "2026-10-24T05:30:00Z" },
  },
  { booking_amount_state: "moved", deposit_state: "paid" }
);

/** GameZone said yes to 2 of 3 (the Meta VR Glasses left out): pay ₹3,351 by 5:20 pm today. */
const PS5_NUMBER = "RN-24907";
export const ps5Lines: BookingLine[] = [
  line(1, PS5_NUMBER, item("ps5-fifa-gamezone", "PS5 with FIFA", PS5), "1800.00", "5000.00"),
  line(2, PS5_NUMBER, item("bluetooth-speaker-gamezone", "Bluetooth speaker", SPEAKER), "1650.00", "3000.00"),
  line(3, PS5_NUMBER, item("meta-vr-glasses-gamezone", "Meta VR Glasses", META_VR), "1350.00", "4000.00", "refused"),
];
const ps5Accepted = booking(
  {
    number: PS5_NUMBER,
    stage: "accepted",
    ring_state: "",
    product: item("ps5-fifa-gamezone", "PS5 with FIFA + 1 more", PS5),
    shop: shop("GameZone Rentals", "HSR Layout"),
    first_day: "2026-10-31",
    last_day: "2026-11-02",
    days: 3,
    lines: ps5Lines,
    pay_now: { purpose: "rent", amount: "3351.00", deposit_part: "0.00", due_at: PAY_BY, payment: null },
  },
  { rent: "3450.00", pay_after_accept: "3351.00", rent_due_at: PAY_BY, deposit: "8000.00" }
);

/** Still being asked: PlayHub, Fri 6 – Sun 8 Nov (under the tab bar). */
const metaAsking = booking({
  number: "RN-24960",
  product: item("meta-vr-glasses-playhub", "Meta VR Glasses", META_VR),
  shop: shop("PlayHub", "Whitefield"),
  first_day: "2026-11-06",
  last_day: "2026-11-08",
});

// ---- Past --------------------------------------------------------------------------------------------------------------

const racketDone = booking(
  {
    number: "RN-24702",
    stage: "closed",
    ring_state: "",
    product: item("wilson-pro-staff-97-ace", "Wilson Pro Staff 97 tennis racket", RACKET),
    shop: shop("Ace Sports", "Jayanagar"),
    first_day: "2026-10-10",
    last_day: "2026-10-11",
    days: 2,
  },
  { booking_amount_state: "moved", deposit_state: "settled" }
);
const bagCancelled = booking({
  number: "RN-24655",
  exit: "cancelled_by_customer",
  product: item("boxing-bag-fitrent", "Boxing Bag", BOXING_BAG),
  shop: shop("FitRent", "BTM Layout"),
  first_day: "2026-10-03",
  last_day: "2026-10-05",
});
const ps5Lapsed = booking(
  {
    number: "RN-24610",
    stage: "accepted",
    exit: "lapsed_unpaid",
    product: item("ps5-fifa-gamezone", "PS5 with FIFA", PS5),
    shop: shop("GameZone Rentals", "HSR Layout"),
    first_day: "2026-10-02",
    last_day: "2026-10-04",
  },
  { booking_amount_state: "kept" }
);
// Refused, and the ₹99 already went back: no "Pick another option" line.
const metaRefused = booking(
  {
    number: "RN-24533",
    exit: "refused",
    exit_reason: "no_unit",
    product: item("meta-vr-glasses-playhub", "Meta VR Glasses", META_VR),
    shop: shop("PlayHub", "Whitefield"),
    first_day: "2026-09-26",
    last_day: "2026-09-27",
    days: 2,
  },
  { booking_amount_state: "refunded" }
);

const page = (results: BookingCustomer[]): BookingsPage => ({ results, counts: { open: 4, past: 4 }, current_page: 1, total_pages: 1 });
export const ACTIVE = [speakerReady, coffeeReady, ps5Accepted, metaAsking];
export const PAST = [racketDone, bagCancelled, ps5Lapsed, metaRefused];

const LIST = "GET /api/bookings/";
const tab = (responses: Record<string, unknown>, design?: object, user = asha): DevFixture => ({
  route: "MainTabs",
  params: { screen: "Rentals", ...(design ? { params: { design } } : {}) },
  responses,
  session: user === asha ? session : { user },
});

/** Design fixtures for Figma section 06, the Rentals tab (ENG-431 G1), keyed by frame id. */
export const fixtures: Record<string, DevFixture> = {
  // rentals-tab · Active: three cards on screen, the fourth under the tab bar.
  "2089:30076": tab({ [LIST]: page(ACTIVE) }),
  // rentals-tab · Past: opened on Past by seed (both lists answer from the one path; only the shown one reads).
  "2089:30215": tab({ [LIST]: page(PAST) }, { list: "past" }),
  // rentals-tab · Empty (Active).
  "2089:30339": tab({ [LIST]: { results: [], counts: { open: 0, past: 0 }, current_page: 1, total_pages: 1 } }),
  // rentals-tab · Load error: nothing listed, so the session 404s the list and MyRentals shows its error.
  "2089:30410": tab({}),
  // rentals-merchant-mine · My rentals: a merchant opens on ShopHome's "mine" segment (ENG-433 seed); its own reads 404.
  "2089:30544": tab({ [LIST]: page(ACTIVE) }, { segment: "mine" }, { ...asha, account_type: "merchant" }),
};
