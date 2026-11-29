import type { BookingCustomer } from "@/lib/booking";
import type { Capture, Captures, ShotList } from "@/lib/capture";
import type { CourierStep } from "@/lib/delivery";
import { HELP, NUMBER, booking, photo, session } from "./06-common";
import type { DevFixture } from "./registry";

// ENG-431 G3: courier day-of (2089:36971, 37117, 37174), check before you take it (2090:20802, 20980) and refuse at
// the door (2090:21117, 21182). Every state is the code's real fields; the dev seeds only set a scroll offset, the code
// shown, and the refuse form's first values. MONEY and SAFETY: no body has a pay page (`pay_now: null`), no write is
// listed (status, captures PUT, refuse, help POST, presigned URLs get the interceptor's 409), and the rider's tracking
// page is an example.com address. Never tap the Rider row's discs, Call via Renit, Open it on camera or Send to Renit.

// Photos: 3x crops of the frames' 78pt tiles (2090:21144, 2090:21219); Figwright's save_image_fills did not answer.
const SPEAKER = photo(require("@/dev/assets/06-courier/door-speaker.png"));
const COFFEE = photo(require("@/dev/assets/06-courier/door-coffee-machine.png"));

// Sat 24 Oct in IST (UTC+5:30): the courier frames' morning.
const at = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return new Date(Date.UTC(2026, 9, 24, h, m) - 5.5 * 3600_000).toISOString();
};

// ---- Courier day-of ---------------------------------------------------------------------------------------------------

const COURIER_NUMBER = "RN-24852";
const READ_COURIER = `GET /api/bookings/${COURIER_NUMBER}/`;
const DESK = "+91 80 4718 2200";

const step = (key: string, label: string, state: CourierStep["state"], when: string | null, sub: string | null = null): CourierStep => ({
  key,
  label,
  sub,
  at: when ? at(when) : null,
  state,
});

const coffee = (over: Partial<BookingCustomer>): BookingCustomer =>
  booking({
    number: COURIER_NUMBER,
    stage: "ready",
    ring_state: "",
    product: { name: "coffee-machine-brewbox", title: "Coffee machine", cover_image: COFFEE },
    shop: { ...booking().shop, name: "BrewBox", locality: "Koramangala" },
    first_day: "2026-10-24",
    last_day: "2026-10-26",
    delivery_mode: "owner_delivery",
    delivered_by: "renit",
    // Locality left empty so `deliveryPlace` prints the frame's one line ("Flat 302, Palm Grove, 80 Feet Rd, Koramangala").
    delivery_address: {
      id: 7,
      address: "Flat 302, Palm Grove, 80 Feet Rd, Koramangala, Bengaluru",
      address_line_1: "Flat 302, Palm Grove",
      address_line_2: "80 Feet Rd, Koramangala",
      locality: "",
      address_type: "home",
      label: "",
      coordinates: { lat: 12.9352, long: 77.6245 },
    },
    window: { start: at("10:00"), end: at("11:00") },
    day: { call_number: DESK, call_from: at("08:00"), my_status: "", their_status: "", no_show_from: null, handover_code: null },
    can: ["refuse_at_door", "get_help"],
    ...over,
  });

const courierBlock = (over: Partial<NonNullable<BookingCustomer["courier"]>>): NonNullable<BookingCustomer["courier"]> => ({
  state: "picked_up",
  steps: [],
  banner: null,
  seal: "R-1234",
  rider: null,
  return: { state: "not_set", window: null, earliest: "2026-10-26", seal: null },
  attempt: 1,
  not_delivered_reason: null,
  open_by: null,
  ...over,
});

// 36971/37117: the rider has it (`picked_up`, so "Open it on camera" is in the bar) and no `open_by` yet.
const onTheWay = coffee({
  server_time: at("09:52"),
  courier: courierBlock({
    state: "picked_up",
    steps: [
      step("packed", "Packed and sealed", "done", "09:05", "Seal R-1234"),
      step("rider_booked", "Rider booked", "done", "09:20", "Ravi, bike MH02AB1234"),
      step("picked_up", "Picked up", "now", null, "On the way to you, arriving 10:00 – 11:00 am"),
      step("delivered", "Delivered", "todo", null),
      step("rental_started", "Rental started", "todo", null),
    ],
    rider: {
      name: "Ravi",
      vehicle: "Bike",
      plate: "MH02AB1234",
      phone: "+91 98450 11223",
      tracking_url: "https://track.example.com/RN-24852",
    },
  }),
});

// 37174: delivered at 10:42, open it on camera by 11:12, 10:49 now (23 min left); the rider has gone.
const delivered = coffee({
  server_time: at("10:49"),
  courier: courierBlock({
    state: "delivered",
    open_by: at("11:12"),
    steps: [
      step("packed", "Packed and sealed", "done", "09:05", "Seal R-1234"),
      step("rider_booked", "Rider booked", "done", "09:20", "Ravi, bike MH02AB1234"),
      step("picked_up", "Picked up", "done", "09:48"),
      step("delivered", "Delivered", "done", "10:42", "Open it on camera by 11:12 am"),
      step("opened", "Opened on camera", "now", null, "Renit starts your rental at 12:42 pm if you don't record it"),
    ],
  }),
});

const SHOTS = [
  { key: "front", label: "Front" },
  { key: "back", label: "Back" },
  { key: "left", label: "Left side" },
  { key: "right", label: "Right side" },
  { key: "marks", label: "Marks and wear" },
  { key: "label", label: "Label or serial number" },
];
const shotList = (included: string[]): ShotList => ({
  shots: SHOTS.map((shot) => ({ ...shot, hint: "" })),
  video_hint: "Switch it on and show it working.",
  included_items: included,
  // 20802 draws the Video tiles: the list asks for one (ENG-453 drops the tile and "and video" when it does not).
  video_required: true,
  id_match_required: false,
});

const courierDay = (body: BookingCustomer, design?: object): DevFixture => ({
  route: "Booking",
  params: { number: COURIER_NUMBER, ...(design ? { design } : {}) },
  responses: {
    [READ_COURIER]: body,
    "GET /api/help/": HELP,
    [`GET /api/bookings/${COURIER_NUMBER}/shot-list/`]: shotList(["Coffee machine", "Milk jug"]),
  },
  session,
});

// ---- Check before you take it ----------------------------------------------------------------------------------------

const capture = (side: "customer" | "owner", url: string, checklist: [string, boolean][]): Capture => ({
  moment: "handover",
  side,
  recorded_by_other_side: false,
  // One photo per item, but a distinct address per shot: tiles are keyed by it.
  shots: SHOTS.map((shot) => ({ ...shot, url: `${url}#${shot.key}`, taken_at: at("16:05") })),
  video: { url, taken_at: at("16:06") },
  checklist: checklist.map(([item, ticked]) => ({ item, ticked })),
  id_match_ticked: null,
  missing: [],
  complete: true,
  completed_at: at("16:06"),
});

const INCLUDED = ["Bluetooth speaker", "Charging cable", "Carry strap"];
const bothSets: Captures = {
  handover: {
    customer: capture("customer", SPEAKER, INCLUDED.map((item) => [item, true])),
    // "Not ticked by the shop" under Carry strap (20802).
    owner: capture("owner", SPEAKER, INCLUDED.map((item) => [item, item !== "Carry strap"])),
  },
  return: { customer: null, owner: null },
} as Captures;

// The 05 speaker from SkyHire, at the counter: both sets in, the code ready to show.
const atCounter = booking({
  stage: "ready",
  ring_state: "",
  window: { start: at("16:00"), end: at("17:00") },
  day: { call_number: "+91 98450 77310", call_from: at("14:00"), my_status: "i_am_here", their_status: "", no_show_from: null, handover_code: "482915" },
  captures: { handover: { mine: true, theirs: true }, return: { mine: false, theirs: false } },
  can: ["refuse_at_door", "get_help"],
  server_time: at("16:10"),
});

const check = (design?: object): DevFixture => ({
  route: "BookingCheck",
  params: { number: NUMBER, ...(design ? { design } : {}) },
  responses: {
    [`GET /api/bookings/${NUMBER}/`]: atCounter,
    [`GET /api/bookings/${NUMBER}/captures/`]: bothSets,
    [`GET /api/bookings/${NUMBER}/shot-list/`]: shotList(INCLUDED),
  },
  session,
});

// ---- Refuse at the door ------------------------------------------------------------------------------------------------

const mineOnly = (url: string): Captures =>
  ({ handover: { customer: capture("customer", url, []), owner: null }, return: { customer: null, owner: null } }) as Captures;

const refuse = (number: string, body: BookingCustomer, url: string, design: object): DevFixture => ({
  route: "BookingRefuse",
  params: { number, design },
  responses: {
    [`GET /api/bookings/${number}/`]: body,
    [`GET /api/bookings/${number}/captures/`]: mineOnly(url),
  },
  session,
});

export const fixtures: Record<string, DevFixture> = {
  "2089:36971": courierDay(onTheWay),
  // Crops of the full scroll (plan, F+crops). The body is 1254; the scroll's viewport is about 578 on the iPhone 17e
  // (47 + 56 above, 45 + 84 + 34 below) and 635 on the emulator (24 + 56 above, 45 + 84 below), so the end is s670 on
  // iOS (max about 676) and s615 on Android (max about 619). s400 (the When it arrives card) suits both.
  "2089:36971.s400": courierDay(onTheWay, { scrollY: 400 }),
  "2089:36971.s670": courierDay(onTheWay, { scrollY: 670 }),
  "2089:36971.s615": courierDay(onTheWay, { scrollY: 615 }),
  "2089:37117": courierDay(onTheWay),
  "2089:37174": courierDay(delivered),
  "2090:20802": check(),
  "2090:20980": check({ shown: true }),
  // The code block (body 642–774) of a 798 body: y 188–212 on iOS (viewport about 586), 131–155 on Android (about 643).
  "2090:20980.s200": check({ shown: true, scrollY: 200 }),
  "2090:20980.s145": check({ shown: true, scrollY: 145 }),
  "2090:21117": refuse(NUMBER, { ...atCounter, captures: { handover: { mine: true, theirs: false }, return: { mine: false, theirs: false } }, can: ["refuse_at_door"] }, SPEAKER, {
    statement: "The grille on the left side is cracked and the carry strap is missing.",
  }),
  "2090:21182": refuse(COURIER_NUMBER, delivered, COFFEE, { problem: "seal_broken" }),
};
