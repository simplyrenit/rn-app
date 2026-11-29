import type { CaptureDraft, Captures, ShotList } from "@/lib/capture";
import type { BookingShop } from "@/lib/shop-booking";
import type { CourierStep, OwnerCourier } from "@/lib/shop-courier";
import type { ShopDayDesign } from "@/screens/shop/courier";
import type { DevFixture } from "./registry";
import { fixtures as groupB } from "./09-b";
import { fixtures as groupC } from "./09-c";
import { GREY_TILE, RADIO_TILE, VR_TILE, at, booking, capture, noCaptures, shopBooking, shopUser, shotList, ticked } from "./09-common";

/**
 * Design fixtures for Figma section 09 (ENG-434), keyed by frame id (registry.ts). Group A's frames are here: the shop's
 * handover (2094:*), the courier handover (2095:23664, 23805) and the return (2096:*, 2171:31305). Each scroll crop is a
 * literal `<id>.s<y>` key with `design.scrollY = y` (plan §3.1). Signed in as `shopUser` (a design session): every
 * write gets a 409, so no code, Packed, "Handed to rider", early-return answer or report reaches QA.
 */

// ---- Kabir, the DJI drone, self pickup (2094:23133, 2094:23454) ----------------------------------------------------

const DJI_INCLUDED = ["Remote controller", "3 batteries", "Charging hub", "Carry case"];
const djiList = shotList(DJI_INCLUDED, { id_match_required: true });

const kabir = booking({
  number: "RN-24812",
  product: { name: "dji-mini-4-pro", title: "DJI Mini 4 Pro", shop_code: "DJI-M4", cover_image: null, quantity: 1 },
  customer: {
    first_name: "Kabir",
    last_initial: "A",
    full_name: "Kabir Arora",
    id_checked: true,
    rentals_completed: 4,
    area: "Andheri West",
    distance_km: "3.1",
    address: null,
  },
  id_match_required: true,
  window: { start: at("23", "10:00"), end: at("23", "11:00") },
  return_by: at("24", "11:00"),
});

// 2094:23133: Kabir is on the way (9:52 am), both sets in, the code typed (seed), before the 11:30 am no-show time.
const djiCaptures = {
  ...noCaptures,
  handover: {
    owner: capture("handover", "owner", GREY_TILE, ticked(DJI_INCLUDED), at("23", "09:40")),
    customer: capture("handover", "customer", GREY_TILE, ticked(DJI_INCLUDED, ["Carry case"]), at("23", "09:58")),
  },
};
const handoverReady: BookingShop = {
  ...kabir,
  day: {
    call_number: "+91 98765 43210",
    call_from: at("23", "08:00"),
    my_status: "i_am_here",
    their_status: "on_my_way",
    their_status_at: at("23", "09:52"),
    no_show_from: at("23", "11:30"),
    handover_code: null,
    return_code: null,
  },
  captures: { handover: { mine: true, theirs: true }, return: { mine: false, theirs: false } },
  can: ["set_status", "enter_handover_code", "no_show", "get_help"],
  server_time: at("23", "10:05"),
};

// 2094:23454: started at 10:14 am; the shop's own record is sealed here and uploading (5 of 7, a seeded draft), so the
// payout waits for it. Kabir's set is in.
const started: BookingShop = {
  ...kabir,
  // The frame draws no ID line under "Record its condition", which the code prints whenever the booking asks for the ID
  // match; a booking that does not ask is the state the frame shows.
  id_match_required: false,
  stage: "out",
  handover_at: at("23", "10:14"),
  money: {
    ...kabir.money,
    payout: { status: "none", status_reason: null, text: "Sent on the day of handover", amount: "3600", due_at: null, paid_at: null, more: 0 },
  },
  captures: { handover: { mine: false, theirs: true }, return: { mine: false, theirs: false } },
  can: ["get_help"],
  server_time: at("23", "10:20"),
};
const file = (uploaded: boolean) => ({ uri: GREY_TILE, taken_at: "2026-11-23T04:35:00.000Z", url: uploaded ? GREY_TILE : null });
const uploadingDraft = (list: ShotList): CaptureDraft => ({
  id: "RN-24812:handover:owner",
  number: "RN-24812",
  moment: "handover",
  side: "owner",
  forOther: false,
  list,
  // Five of the seven files are up: five shots; the label shot and the video still go.
  shots: Object.fromEntries(list.shots.map((shot) => [shot.key, file(shot.key !== "label")])),
  video: { ...file(false), seconds: 14, bytes: 38 * 1024 * 1024 },
  checklist: ticked(DJI_INCLUDED),
  idMatch: true,
  sealed: true,
  done: false,
  awaitingCode: false,
  error: null,
  shooting: null,
  refusedAt: null,
  generic: false,
});

// ---- Rohan, the Epson projector, owner delivery, the day before (2094:23337) -----------------------------------------

const beforeWindow = booking({
  number: "RN-24818",
  product: { name: "epson-projector", title: "Epson projector", shop_code: "EPS-01", cover_image: null, quantity: 1 },
  customer: {
    first_name: "Rohan",
    last_initial: "S",
    full_name: null,
    id_checked: true,
    rentals_completed: 2,
    area: "Bandra West",
    distance_km: "2.8",
    address: "14, Pali Hill Road, Bandra West, Mumbai 400050",
    coordinates: { lat: 19.0664, long: 72.8266 },
  },
  delivery_mode: "owner_delivery",
  window: { start: at("23", "14:00"), end: at("23", "15:00") },
  return_by: at("24", "15:00"),
  money: { ...kabir.money, deposit_state: "due" },
  day: {
    call_number: null,
    call_from: at("23", "12:00"),
    my_status: "",
    their_status: "",
    no_show_from: at("23", "15:30"),
    handover_code: null,
    return_code: null,
  },
  can: ["set_status", "no_show", "get_help"],
  server_time: at("22", "18:00"),
});

// ---- Meera, the Meta VR glasses, Renit's courier (2095:23664, 23805; 2096:27377, 27556; 2171:31305) ----------------

// No VR frame (23664, 23805, 27377, 27556, 31305) draws a "What's included" list: the listing names no items.
const VR_INCLUDED: string[] = [];
const vrList = shotList(VR_INCLUDED);
const step = (key: string, label: string, sub: string | null, state: CourierStep["state"]): CourierStep => ({ key, label, sub, at: null, state });

const OUT_LATER = [
  step("delivered", "Delivered", "Waiting for the customer's recording", "todo"),
  step("received", "Opened on camera", "Your payout has started", "todo"),
];
const RETURN_TODO = [
  step("at_shop", "Back at the shop", "Record it in the app", "todo"),
  step("return_received", "Received by the shop", "Report any problem within 24 hours", "todo"),
];

const courier = (over: Partial<OwnerCourier>): OwnerCourier => ({
  state: null,
  steps: [],
  banner: null,
  seal: null,
  rider: null,
  pack_by: at("23", "09:15"),
  return: { state: "not_set", window: null, earliest: "2026-11-26", seal: null },
  attempt: 1,
  not_delivered_reason: null,
  ...over,
});

const meera = booking({
  number: "RN-24857",
  product: { name: "meta-vr-glasses", title: "Meta VR Glasses", shop_code: "VR-Q3", cover_image: null, quantity: 1 },
  customer: {
    first_name: "Meera",
    last_initial: "J",
    full_name: null,
    id_checked: true,
    rentals_completed: 1,
    area: "Powai",
    distance_km: "6.4",
    address: null,
  },
  delivery_mode: "owner_delivery",
  delivered_by: "renit",
  window: { start: at("23", "11:00"), end: at("23", "13:00") },
  return_by: at("26", "18:00"),
  first_day: "2026-11-24",
  last_day: "2026-11-26",
  days: 3,
});
const courierDay = { ...meera.day, call_number: "+91 22 4000 1234" };

// 2095:23664: packing, the record (with the seal photo) in, the seal number typed (seed), before 9:15 am.
const packing: BookingShop = {
  ...meera,
  day: courierDay,
  courier: courier({
    steps: [
      step("pack", "Pack by 9:15 am", "Seal it, record it, tap Packed", "now"),
      step("rider", "Rider booked", null, "todo"),
      step("picked_up", "Handed to rider", "On the way to the customer", "todo"),
      ...OUT_LATER,
    ],
  }),
  captures: { handover: { mine: true, theirs: false }, return: { mine: false, theirs: false } },
  can: ["mark_packed", "get_help"],
  server_time: at("23", "08:40"),
};

// 2095:23805: packed (R-2207), Suresh K. at the shop with the OTP, one photo of the bag taken (seed).
const riderHere: BookingShop = {
  ...packing,
  courier: courier({
    state: "rider_assigned",
    seal: "R-2207",
    rider: { name: "Suresh K.", vehicle: "Bike", plate: "MH 02 AB 1234", otp: "4471" },
    steps: [
      step("packed", "Packed", "Seal R-2207", "done"),
      step("rider", "Rider booked", "Suresh K. · MH 02 AB 1234. OTP 4471", "now"),
      step("picked_up", "Handed to rider", "On the way to the customer", "todo"),
      ...OUT_LATER,
    ],
  }),
  can: ["handed_to_rider", "get_help"],
  server_time: at("23", "09:20"),
};

const DONE_OUT = [
  step("packed", "Packed", "Seal R-2207", "done"),
  step("rider", "Rider booked", "Suresh K. · MH 02 AB 1234. OTP 4471", "done"),
  step("picked_up", "Handed to rider", "On the way to the customer", "done"),
  step("delivered", "Delivered", null, "done"),
  step("received", "Opened on camera", "Your payout has started", "done"),
];
const RETURN_WINDOW = { from: at("26", "16:00"), to: at("26", "18:00") };
const vrCaptures = (returnOwner: boolean) => ({
  handover: {
    owner: capture("handover", "owner", VR_TILE, ticked(VR_INCLUDED), at("24", "09:00")),
    customer: capture("handover", "customer", VR_TILE, ticked(VR_INCLUDED), at("24", "12:10")),
  },
  return: { owner: returnOwner ? capture("return", "owner", VR_TILE, ticked(VR_INCLUDED), at("26", "17:05")) : null, customer: null },
});

// 2096:27377: out, the return rider has it ("picked_up"), arriving Thu 26 Nov 4–6 pm; the shop's return record not made.
const arriving: BookingShop = {
  ...meera,
  stage: "out",
  handover_at: at("24", "12:10"),
  day: courierDay,
  courier: courier({
    state: "delivered",
    seal: "R-2207",
    steps: [
      ...DONE_OUT,
      step("return_window", "Return window picked", "Thu 26 Nov, 4:00 – 6:00 pm", "done"),
      step("return_rider", "Rider booked", "Suresh K. · MH 02 AB 1234. OTP 6620", "done"),
      step("return_picked_up", "Item arriving", "Thu 26 Nov, 4:00 – 6:00 pm", "now"),
      ...RETURN_TODO,
    ],
    return: { state: "picked_up", window: RETURN_WINDOW, earliest: "2026-11-26", seal: "R-3310" },
  }),
  captures: { handover: { mine: true, theirs: true }, return: { mine: false, theirs: false } },
  can: ["get_help"],
  server_time: at("26", "16:30"),
};

// 2171:31305: out, and Meera asked for it back Tue 24 Nov, 2–3 pm. The shop's reply is due 1:42 pm; the server's clock
// is 11:00 am, so the card shows. The return state is one the receipt notice is drawn for (the frame draws it). Never
// tap Accept or Decline: no POST is listed, so either gets the design session's 409.
const askedEarly: BookingShop = {
  ...arriving,
  courier: courier({
    state: "delivered",
    seal: "R-2207",
    steps: [
      ...DONE_OUT,
      step("return_window", "Return window picked", null, "now"),
      step("return_rider", "Rider booked", null, "todo"),
      step("return_picked_up", "Item arriving", null, "todo"),
      ...RETURN_TODO,
    ],
    return: {
      state: "rider_assigned",
      window: null,
      earliest: "2026-11-26",
      seal: "R-3310",
      request: { now: false, start: at("24", "14:00"), end: at("24", "15:00"), asked_at: at("24", "10:50"), reply_by: at("24", "13:42"), outcome: null },
    },
  }),
  can: ["get_help", "answer_early_return"],
  server_time: at("24", "11:00"),
};

// 2096:27556: Borzo's return ended the rental at 5:02 pm, the bag at the counter; the shop's return record not made.
const backAtShop: BookingShop = {
  ...arriving,
  stage: "returned",
  returned_at: at("26", "17:02"),
  courier: courier({
    state: "delivered",
    seal: "R-2207",
    steps: [...DONE_OUT],
    return: { state: "at_shop", window: RETURN_WINDOW, earliest: "2026-11-26", seal: "R-3310" },
  }),
  server_time: at("26", "17:10"),
};

// ---- Neha, the Saregama Carvaan radio, the return at the counter (2096:26964, 27115, 27261) ------------------------

const RADIO_INCLUDED = ["Power adapter", "Remote"];
const radioList = shotList(RADIO_INCLUDED);
const radioCaptures = {
  handover: {
    owner: capture("handover", "owner", RADIO_TILE, ticked(RADIO_INCLUDED), at("20", "10:00")),
    customer: capture("handover", "customer", RADIO_TILE, ticked(RADIO_INCLUDED), at("20", "10:05")),
  },
  return: {
    owner: capture("return", "owner", RADIO_TILE, ticked(RADIO_INCLUDED), at("22", "19:20")),
    customer: capture("return", "customer", RADIO_TILE, ticked(RADIO_INCLUDED), at("22", "19:25")),
  },
};
const neha = booking({
  number: "RN-24766",
  product: { name: "saregama-carvaan", title: "Saregama Carvaan radio", shop_code: "SGM-C", cover_image: null, quantity: 1 },
  customer: {
    first_name: "Neha",
    last_initial: "K",
    full_name: null,
    id_checked: true,
    rentals_completed: 6,
    area: "Juhu",
    distance_km: "4.0",
    address: null,
  },
  stage: "out",
  first_day: "2026-11-20",
  last_day: "2026-11-22",
  days: 3,
  handover_at: at("20", "10:05"),
  return_by: at("22", "21:00"),
  day: { ...kabir.day, return_code: "507318" },
  captures: { handover: { mine: true, theirs: true }, return: { mine: true, theirs: true } },
  can: ["get_help"],
  server_time: at("22", "19:30"),
});
// 2096:27261: the code typed at 7:42 pm; a problem can be reported until 7:42 pm Mon 23 Nov.
const returned: BookingShop = {
  ...neha,
  stage: "returned",
  returned_at: at("22", "19:42"),
  report_problem_until: at("23", "19:42"),
  can: ["report_problem", "get_help"],
  server_time: at("22", "19:50"),
};

// ---- The entries --------------------------------------------------------------------------------------------------

type Open = { list: ShotList; captures?: Captures; design?: ShopDayDesign; drafts?: CaptureDraft[] };

const open = (route: "ShopHandover" | "ShopReturn", b: BookingShop, { list, captures, design, drafts }: Open): DevFixture => ({
  route,
  params: { number: b.number, ...(design ? { design } : {}) },
  responses: shopBooking(b, { list, captures }),
  session: { user: shopUser },
  ...(drafts ? { drafts } : {}),
});

/** The frame and its scroll crops (plan §3.1), each crop the same fixture scrolled by `y`. */
const withCrops = (id: string, fixture: (scrollY?: number) => DevFixture, ys: number[]): Record<string, DevFixture> => ({
  [id]: fixture(),
  ...Object.fromEntries(ys.map((y) => [`${id}.s${y}`, fixture(y)])),
});

const seeded = (design: ShopDayDesign, scrollY?: number): ShopDayDesign => (scrollY ? { ...design, scrollY } : design);
const scrolled = (scrollY?: number): ShopDayDesign | undefined => (scrollY ? { scrollY } : undefined);

export const fixtures: Record<string, DevFixture> = {
  // Groups B (capture) and C (no-show report, report a problem, claims) keep their frames in their own files.
  ...groupB,
  ...groupC,
  ...withCrops(
    "2094:23133",
    (y) => open("ShopHandover", handoverReady, { list: djiList, captures: djiCaptures, design: seeded({ code: "482913" }, y) }),
    [734, 1107]
  ),
  ...withCrops("2094:23337", (y) => open("ShopHandover", beforeWindow, { list: shotList(["Remote", "HDMI cable"]), design: scrolled(y) }), [622]),
  ...withCrops(
    "2094:23454",
    (y) =>
      open("ShopHandover", started, {
        list: djiList,
        captures: { ...djiCaptures, handover: { owner: null, customer: djiCaptures.handover.customer } },
        design: scrolled(y),
        drafts: [uploadingDraft(djiList)],
      }),
    [700, 946]
  ),
  // Never tap Packed or "Handed to rider" (a courier order); the bars are only looked at.
  ...withCrops(
    "2095:23664",
    (y) =>
      open("ShopHandover", packing, {
        list: vrList,
        captures: { ...noCaptures, handover: { owner: vrCaptures(false).handover.owner, customer: null } },
        design: seeded({ seal: "R-2207" }, y),
      }),
    [616]
  ),
  ...withCrops(
    "2095:23805",
    (y) =>
      open("ShopHandover", riderHere, {
        list: vrList,
        captures: { ...noCaptures, handover: { owner: vrCaptures(false).handover.owner, customer: null } },
        design: seeded({ photos: [{ uri: GREY_TILE, url: null }] }, y),
      }),
    [522]
  ),
  ...withCrops("2096:26964", (y) => open("ShopReturn", neha, { list: radioList, captures: radioCaptures, design: scrolled(y) }), [445]),
  ...withCrops(
    "2096:27115",
    (y) => open("ShopReturn", neha, { list: radioList, captures: radioCaptures, design: seeded({ verdict: "good" }, y) }),
    [556]
  ),
  ...withCrops("2096:27261", (y) => open("ShopReturn", returned, { list: radioList, captures: radioCaptures, design: scrolled(y) }), [358]),
  ...withCrops("2096:27377", (y) => open("ShopReturn", arriving, { list: vrList, captures: vrCaptures(false), design: scrolled(y) }), [734, 892]),
  ...withCrops("2096:27556", (y) => open("ShopReturn", backAtShop, { list: vrList, captures: vrCaptures(false), design: scrolled(y) }), [554]),
  ...withCrops("2171:31305", (y) => open("ShopReturn", askedEarly, { list: vrList, captures: vrCaptures(false), design: scrolled(y) }), [734, 938]),
};
