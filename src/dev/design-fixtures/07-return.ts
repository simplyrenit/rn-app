import type { ReturnWindows } from "@/backend/bookings";
import type { BookingCustomer, TimeWindow } from "@/lib/booking";
import type { Capture, Captures, ShotList } from "@/lib/capture";
import type { CourierStep, EarlyReturnRequest } from "@/lib/delivery";
import { HELP, booking, photo, session } from "./07-common";
import type { DevFixture } from "./registry";

// ENG-432 G1: the return window (2089:22208, 31804, 31867; 2171:30925, 31003) and the return (2089:31299 … 31702,
// 2171:31090, 31194). Every state is the code's real fields; the dev seeds only set the first pick and day shown
// (return-window), the refused code's line and a scroll offset (return). MONEY and SAFETY: no body has a pay page
// (`pay_now: null`), and no write is listed (return-window POST, early-return POST, the return code, captures PUT get
// the interceptor's 409). Never tap Confirm, Ask the shop, Finish the return, Record its condition or the Rider row.

// A 3x crop of the frame's 50pt MomentSets tile (2089:31455); Figwright's save_image_fills did not answer.
const SPEAKER = photo(require("@/dev/assets/07-return/return-speaker.png"));

/** An instant in IST (UTC+5:30), "2026-10-26", "17:40". */
const ist = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+05:30`).toISOString();
const slot = (day: string, from: string, to: string): TimeWindow => ({ start: ist(day, from), end: ist(day, to) });
/** The frames' courier slots, 10 am to 7 pm with no 1–2 pm; `count` keeps the first ones. */
const slots = (day: string, count = 8) =>
  [
    ["10:00", "11:00"],
    ["11:00", "12:00"],
    ["12:00", "13:00"],
    ["14:00", "15:00"],
    ["15:00", "16:00"],
    ["16:00", "17:00"],
    ["17:00", "18:00"],
    ["18:00", "19:00"],
  ]
    .slice(0, count)
    .map(([from, to]) => slot(day, from, to));

const NUMBER = "RN-24831";
const READ = `GET /api/bookings/${NUMBER}/`;
const shotList: ShotList = {
  shots: ["Front", "Back", "Left side", "Right side", "Marks and wear", "Label or serial number"].map((label) => ({
    key: label.toLowerCase().replace(/ /g, "_"),
    label,
    hint: "",
  })),
  video_hint: "Switch it on and show it working.",
  included_items: ["Bluetooth speaker", "Charging cable", "Carry strap"],
  video_required: true,
  id_match_required: false,
};

// ---- Courier booking (the speaker, by Renit's courier partner) ----------------------------------------------------------

const step = (key: string, label: string, state: CourierStep["state"], at: string | null = null, sub: string | null = null): CourierStep => ({
  key,
  label,
  sub,
  at,
  state,
});

/** The delivery leg, all done: only the return leg (from `return_window`) is drawn on the Return screen. */
const outLeg = (day: string) => [
  step("packed", "Packed and sealed", "done", ist(day, "09:05")),
  step("rider_booked", "Rider booked", "done", ist(day, "09:20")),
  step("picked_up", "Picked up", "done", ist(day, "09:48")),
  step("delivered", "Delivered", "done", ist(day, "10:42")),
  step("rental_started", "Rental started", "done", ist(day, "10:50")),
];
const returnLeg = (first: CourierStep, booked: CourierStep): CourierStep[] => [
  first,
  booked,
  step("return_picked_up", "Picked up", "todo", null, "On its way to the shop"),
  step("at_shop", "Back at the shop", "todo"),
  step("received", "Received by the shop", "todo", null, "Your deposit comes back within 48 hours"),
];
const toPick = returnLeg(step("return_window", "Pick a return window", "now"), step("return_rider_booked", "Rider booked", "todo"));

type Courier = NonNullable<BookingCustomer["courier"]>;
const courierBooking = (
  clock: string,
  lastDay: string,
  ret: Partial<Courier["return"]>,
  over: Partial<Courier> = {},
  more: Partial<BookingCustomer> = {}
): BookingCustomer =>
  booking({
    stage: "out",
    ring_state: "",
    delivery_mode: "owner_delivery",
    delivered_by: "renit",
    first_day: "2026-10-24",
    last_day: lastDay,
    courier: {
      state: "delivered",
      steps: [...outLeg("2026-10-24"), ...toPick],
      banner: null,
      seal: "R-1234",
      rider: null,
      return: { state: "not_set", window: null, earliest: lastDay, seal: null, request: null, ...ret },
      attempt: 1,
      not_delivered_reason: null,
      open_by: null,
      ...over,
    },
    can: ["pick_return_window", "get_help"],
    // Both handover sets are in (the courier frames draw no handover record card under the return's).
    captures: { handover: { mine: true, theirs: true }, return: { mine: false, theirs: false } },
    server_time: clock,
    ...more,
  });

// ---- Return window (BookingReturnWindow) ------------------------------------------------------------------------------

/** Sat 24 Oct, 10 am: the last day is Mon 26 Oct (plan, Clocks). */
const OCT_CLOCK = ist("2026-10-24", "10:00");
/** Sat 7 Nov, 9 am: "Today" beside Sun 8 Nov, last day Mon 9 Nov, the shop's answer due 1:42 pm today. */
const NOV_CLOCK = ist("2026-11-07", "09:00");

const windowsFixture = (body: BookingCustomer, windows: ReturnWindows, design?: object): DevFixture => ({
  route: "BookingReturnWindow",
  params: { number: NUMBER, ...(design ? { design } : {}) },
  responses: { [READ]: body, [`GET /api/bookings/${NUMBER}/return-window/`]: windows },
  session,
});

const octBooking = courierBooking(OCT_CLOCK, "2026-10-26", {});
const octWindows = (over: Partial<ReturnWindows> = {}): ReturnWindows => ({
  day: "2026-10-26",
  earliest: "2026-10-26",
  windows: slots("2026-10-26"),
  ...over,
});

// 2171: the shop can take it early (ENG-442): Return now this afternoon, today's and Sunday's slots, then the last day.
const askedEarly: EarlyReturnRequest = {
  start: ist("2026-11-08", "14:00"),
  end: ist("2026-11-08", "15:00"),
  now: false,
  asked_at: ist("2026-11-07", "08:42"),
  reply_by: ist("2026-11-07", "13:42"),
  outcome: null,
};
const novWindows = (request: EarlyReturnRequest | null): ReturnWindows => ({
  day: "2026-11-09",
  earliest: "2026-11-09",
  windows: slots("2026-11-09"),
  early_days: [
    { day: "2026-11-07", windows: slots("2026-11-07") },
    { day: "2026-11-08", windows: slots("2026-11-08") },
  ],
  now: slot("2026-11-07", "16:00", "17:00"),
  reply_by: ist("2026-11-07", "09:30"),
  reply_minutes: 30,
  request,
});

// ---- Return (BookingReturn) ------------------------------------------------------------------------------------------------

/** Mon 26 Oct, the last day: the MomentSets columns read "Now · Mon 26". */
const RETURN_DAY = "2026-10-26";

const capture = (moment: "handover" | "return", side: "customer" | "owner", day: string): Capture => ({
  moment,
  side,
  recorded_by_other_side: false,
  // One photo for every shot, a distinct address per shot: tiles are keyed by it.
  shots: shotList.shots.map((shot) => ({ key: shot.key, label: shot.label, url: `${SPEAKER}#${moment}-${side}-${shot.key}`, taken_at: ist(day, "16:05") })),
  video: { url: SPEAKER, taken_at: ist(day, "16:06") },
  checklist: shotList.included_items.map((item) => ({ item, ticked: true })),
  id_match_ticked: null,
  missing: [],
  complete: true,
  completed_at: ist(day, "16:06"),
});
const handoverOnly = {
  handover: { customer: capture("handover", "customer", "2026-10-24"), owner: capture("handover", "owner", "2026-10-24") },
  return: { customer: null, owner: null },
} as Captures;
const allSets = {
  handover: handoverOnly.handover,
  return: { customer: capture("return", "customer", RETURN_DAY), owner: capture("return", "owner", RETURN_DAY) },
} as Captures;

const returnFixture = (body: BookingCustomer, sets: Captures, design?: object): DevFixture => ({
  route: "BookingReturn",
  params: { number: NUMBER, ...(design ? { design } : {}) },
  responses: {
    [READ]: body,
    "GET /api/help/": HELP,
    [`GET /api/bookings/${NUMBER}/captures/`]: sets,
    [`GET /api/bookings/${NUMBER}/shot-list/`]: shotList,
  },
  session,
});

/** At the counter with SkyHire: out, the code can be typed, the shop may not have come. */
const atCounter = (recorded: boolean, clock: string) =>
  booking({
    stage: "out",
    ring_state: "",
    captures: { handover: { mine: true, theirs: true }, return: { mine: recorded, theirs: recorded } },
    can: ["enter_return_code", "report_owner_absent", "get_help"],
    server_time: clock,
  });

const returned = booking({
  stage: "returned",
  ring_state: "",
  returned_at: ist(RETURN_DAY, "17:40"),
  captures: { handover: { mine: true, theirs: true }, return: { mine: true, theirs: true } },
  can: ["get_help"],
  server_time: ist(RETURN_DAY, "18:00"),
});

// 31607: Ravi is booked for Mon 26 Oct, 4–5 pm; the window was picked at 9:10 am.
const riderBooked = courierBooking(
  ist(RETURN_DAY, "10:00"),
  RETURN_DAY,
  { state: "rider_assigned", window: { from: ist(RETURN_DAY, "16:00"), to: ist(RETURN_DAY, "17:00") } },
  {
    steps: [
      ...outLeg("2026-10-24"),
      ...returnLeg(
        step("return_window", "Return window picked", "done", ist(RETURN_DAY, "09:10"), "Mon 26 Oct, 4:00 – 5:00 pm"),
        step("return_rider_booked", "Rider booked", "now", null, "Ravi K. Give them code 1234")
      ),
    ],
    rider: { name: "Ravi K.", vehicle: "Renit courier partner", plate: null, phone: "+91 98450 11223", tracking_url: "https://track.example.com/RN-24831" },
  },
  { captures: { handover: { mine: true, theirs: true }, return: { mine: true, theirs: false } } }
);

// 31607: the shop has not recorded the return yet.
const riderSets = { ...allSets, return: { customer: allSets.return.customer, owner: null } } as Captures;

export const fixtures: Record<string, DevFixture> = {
  // Return window: last-day slots, 4:00 pm picked by the seed.
  "2089:22208": windowsFixture(octBooking, octWindows(), { picked: ist("2026-10-26", "16:00") }),
  // No slot on Mon 26 Oct, so the server offers Tue 27 Oct (`day` past `earliest`): the warning note, nothing picked.
  "2089:31804": windowsFixture(octBooking, octWindows({ day: "2026-10-27", windows: slots("2026-10-27", 6) })),
  "2089:31867": windowsFixture(octBooking, octWindows({ windows: [] })),
  // Sun 8 Nov shown, 2:00 pm picked: an early ask ("Ask the shop for …").
  "2171:30925": windowsFixture(courierBooking(NOV_CLOCK, "2026-11-09", {}), novWindows(null), {
    day: "2026-11-08",
    picked: ist("2026-11-08", "14:00"),
  }),
  // The ask is open; the last day is shown and nothing is picked (no seed).
  "2171:31003": windowsFixture(courierBooking(NOV_CLOCK, "2026-11-09", { request: askedEarly }), novWindows(askedEarly)),

  // Return: in person, nothing recorded yet, the code ready to type.
  "2089:31299": returnFixture(atCounter(false, ist(RETURN_DAY, "10:00")), handoverOnly),
  // Both records in, a wrong code tried (the seed's line; the boxes stay empty, as a wrong try clears them).
  "2089:31397": returnFixture(atCounter(true, ist(RETURN_DAY, "10:00")), allSets, { codeError: "That code is not right. 2 tries left." }),
  // By courier: no window yet.
  "2089:31511": returnFixture(courierBooking(ist(RETURN_DAY, "10:00"), RETURN_DAY, {}), handoverOnly),
  "2089:31607": returnFixture(riderBooked, riderSets),
  "2089:31702": returnFixture(returned, allSets),
  // ENG-442 on the Return screen: the early ask open, then declined.
  "2171:31090": returnFixture(courierBooking(NOV_CLOCK, "2026-11-09", { request: askedEarly }), handoverOnly),
  "2171:31194": returnFixture(courierBooking(NOV_CLOCK, "2026-11-09", { request: { ...askedEarly, outcome: "declined" } }), handoverOnly),

  // F+crops (ENG-430's rule): the PNGs end at 884/888/890, so the only strip past the frame's bar (content a ≥ 734) is
  // 734 → PNG height − 110, and y is the smallest scroll that shows it (b ≤ y + 622). 31511, 2171:31090/31194 (844) and
  // 31702 (850) hold no such strip.
  "2089:31299.s152": returnFixture(atCounter(false, ist(RETURN_DAY, "10:00")), handoverOnly, { scrollY: 152 }),
  "2089:31397.s156": returnFixture(atCounter(true, ist(RETURN_DAY, "10:00")), allSets, {
    codeError: "That code is not right. 2 tries left.",
    scrollY: 156,
  }),
  "2089:31607.s158": returnFixture(riderBooked, riderSets, { scrollY: 158 }),
};
