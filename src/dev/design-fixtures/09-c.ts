import type { EvidencePhoto } from "@/components/handover/photo-row";
import type { BookingShop } from "@/lib/shop-booking";
import { Image } from "react-native";
import { GREY_TILE, at, help, shopUser } from "./09-common";
import type { DevFixture } from "./registry";

/**
 * Section-09 fixtures of ENG-434 group C: the no-show report (2095:23918), report a problem (2097:28524 / 28598) and
 * the shop's claims (2097:28652 / 28706 / 28775), merged into the registry through 09.ts.
 *
 * Every frame is signed in as 09-common's `shopUser` (a design session), so every read is served here or refused and
 * nothing reaches QA: a send is a 409, never a report, a claim or a reply.
 *
 * The clocks are picked so the code's own words print the frame's: `deadlineLabel` says "on Mon 23 Nov" only two or
 * more days ahead and `momentLabel` drops the day only for today, so each fixture's `server_time` sits on the day the
 * frame's lines need (some a day before the booking's own dates; nothing on these screens shows that).
 */

// A 3x crop of the frames' radio evidence (2097:28524 / 28652 / 28775, square at 72; Figwright's image export timed out).
// 09-common's GREY_TILE is the flat #F2F2F2 photo. Jest resolves no asset source.
const RADIO: string = Image.resolveAssetSource(require("../assets/09c/radio-photo.png"))?.uri ?? "";
const photo = (uri: string): EvidencePhoto => ({ uri, url: null });

const session = { user: shopUser };
const fixture = (route: DevFixture["route"], params: object, responses: Record<string, unknown> = {}): DevFixture => ({
  route,
  params,
  responses: { "GET /help/": help, ...responses },
  session,
});

// ---- 2095:23918: the shop's no-show report, photo taken ------------------------------------------------------------

const noShow = (): DevFixture =>
  fixture("BookingReport", {
    number: "RN-24812",
    kind: "no_show",
    role: "owner",
    name: "Kabir",
    mode: "pickup",
    design: { photos: [photo(GREY_TILE)] },
  });

// ---- 2097:28524 / 28598: report a problem (RN-24766, Neha K., Saregama Carvaan) -------------------------------------

const returned = (over: Partial<BookingShop> = {}): BookingShop => ({
  bill_to: null,
  number: "RN-24766",
  stage: "returned",
  ring_state: "",
  exit: "",
  exit_reason: "",
  is_open: true,
  product: { name: "Saregama Carvaan", title: "Saregama Carvaan radio", shop_code: "SRG-CV", cover_image: RADIO, quantity: 1 },
  customer: {
    first_name: "Neha",
    last_initial: "K",
    full_name: null,
    id_checked: true,
    rentals_completed: 2,
    area: "Bandra West",
    distance_km: "4.1",
    address: null,
  },
  first_day: "2026-11-20",
  last_day: "2026-11-22",
  days: 3,
  delivery_mode: "pickup",
  units: { in_use: 0, quantity: 1 },
  money: {
    rate: "400",
    rent: "1200",
    delivery_fee: "0",
    fee_shown: "60",
    fee_charged: "60",
    you_earn: "1140",
    deposit: "2000",
    deposit_state: "held",
    deposit_ask_at: null,
    deposit_due_at: null,
    rent_pay_minutes: null,
    rent_due_at: null,
    payout: {
      status: "none",
      status_reason: null,
      text: "Paid to your bank on the day of handover",
      amount: "1140",
      due_at: null,
      paid_at: null,
      more: 0,
    },
  },
  answered: { at: at("18", "11:02"), via: "phone", device_name: null, seconds: 60, this_device: true, session_id: null },
  window: null,
  window_request: null,
  return_by: at("22", "20:00"),
  day: {
    call_number: null,
    call_from: null,
    my_status: "",
    their_status: "",
    no_show_from: null,
    handover_code: null,
    return_code: null,
  },
  captures: { handover: { mine: true, theirs: true }, return: { mine: true, theirs: true } },
  returned_at: at("22", "19:42"),
  // "You have until 7:42 pm on Mon 23 Nov.": two days past the fixture's clock (Sat 21), so `deadlineLabel` names the day.
  report_problem_until: at("23", "19:42"),
  claim_open: false,
  claims: [],
  can: ["report_problem", "get_help"],
  timeline: [],
  created_at: at("18", "11:00"),
  server_time: at("21", "18:00"),
  ...over,
});

const reportProblem = (booking: BookingShop, design?: object): DevFixture =>
  fixture("ShopReportProblem", { number: booking.number, ...(design ? { design } : {}) }, {
    [`GET /shop/bookings/${booking.number}/`]: booking,
  });

const filled = (scrollY?: number) => ({
  statement: "The front grille is dented and the remote is missing. Both were fine at the handover.",
  amount: "1200",
  photos: [photo(RADIO), photo(RADIO)],
  ...(scrollY ? { scrollY } : {}),
});

// 28598: nothing left of the deposit (late days took it all): `problemState` "none_left" once `report_problem` is not offered.
const noneLeft = returned({
  can: ["get_help"],
  report_problem_until: null,
  money: { ...returned().money, late_days: 5, late_fee: "2000" },
});

// ---- 2097:28652 / 28706 / 28775: the shop's claims ------------------------------------------------------------------

const claim = (id: number, over: Record<string, unknown>) => ({
  [`GET /claims/${id}/`]: {
    claim: {
      id,
      booking: {
        number: "RN-24766",
        product_title: "Saregama Carvaan radio",
        first_day: "2026-11-20",
        last_day: "2026-11-22",
        customer: { first_name: "Neha", last_initial: "K" },
        deposit: "2000.00",
      },
      kind: "damage",
      lines: [],
      against: "customer",
      raised_by_role: "owner",
      my_side: "raised",
      statement: "The front grille is dented and the remote is missing. Both were fine at the handover.",
      evidence: [RADIO, RADIO],
      amount_claimed: "1200.00",
      reply: null,
      can_reply: false,
      reply_due_at: null,
      decide_by: null,
      status: "open",
      decision: "",
      decided_amount: null,
      decision_note: "",
      effects: [],
      money_pending: false,
      forfeit_at: null,
      return_by: null,
      part_refund_by: null,
      extensions: [],
      ...over,
    },
  },
});

const claimFixture = (id: number, responses: Record<string, unknown>, design?: object): DevFixture =>
  fixture("Claim", { id, ...(design ? { design } : {}) }, responses);

// 28652: the damage the shop raised, waiting. "Sent 8:05 pm" (today, Sat 21), "until 8:05 pm on Mon 23 Nov",
// "by the end of Wed 25 Nov".
const raisedWaiting = claim(9301, {
  created_at: at("21", "20:05"),
  reply_due_at: at("23", "20:05"),
  decide_by: at("25", "20:00"),
  server_time: at("21", "21:00"),
});

// 28706: not as described, against the shop, reply form. "Sent 10:21 am" (today, Sat 21), decided "by the end of
// tomorrow", reply "by 6:00 pm on Mon 23 Nov".
const notAsDescribed = claim(9302, {
  booking: {
    number: "RN-24812",
    product_title: "DJI Mini 4 Pro",
    first_day: "2026-11-22",
    last_day: "2026-11-24",
    customer: { first_name: "Kabir", last_initial: "A" },
    deposit: "5000.00",
  },
  kind: "not_as_described",
  against: "shop",
  raised_by_role: "customer",
  my_side: "against",
  can_reply: true,
  statement: "One of the three batteries does not charge. The listing says three working batteries.",
  evidence: [GREY_TILE, GREY_TILE],
  amount_claimed: null,
  created_at: at("21", "10:21"),
  reply_due_at: at("23", "18:00"),
  decide_by: at("22", "20:00"),
  server_time: at("21", "11:00"),
});

const replyDraft = (scrollY?: number) => ({
  reply: "All three batteries were charged and tested at the counter. Kabir's own handover photo shows them at 100%.",
  photos: [photo(GREY_TILE)],
  ...(scrollY ? { scrollY } : {}),
});

// 28775: decided, upheld, ₹1,000 from Neha's deposit. The clock is Thu 26, so every moment carries its day.
const decided = claim(9303, {
  status: "decided",
  decision: "upheld",
  decided_amount: "1000.00",
  decision_note:
    "The dent is not in the handover photos and is in the return photos. The remote is not in the return photos. ₹1,000 covers both.",
  effects: [{ kind: "deposit_deduction", amount: "1000.00", text: "Paid to you from Neha K.'s deposit" }],
  reply: {
    text: "The dent was there when I collected it. It shows in my handover photo of the marks and wear.",
    evidence: [RADIO],
    at: at("23", "10:02"),
  },
  created_at: at("22", "20:05"),
  reply_due_at: at("23", "20:05"),
  decide_by: at("25", "20:00"),
  decided_at: at("25", "11:20"),
  server_time: at("26", "10:00"),
});

export const fixtures: Record<string, DevFixture> = {
  "2095:23918": noShow(),
  "2097:28524": reportProblem(returned(), filled()),
  "2097:28524.s146": reportProblem(returned(), filled(146)),
  "2097:28598": reportProblem(noneLeft),
  "2097:28652": claimFixture(9301, raisedWaiting),
  "2097:28706": claimFixture(9302, notAsDescribed, replyDraft()),
  "2097:28706.s320": claimFixture(9302, notAsDescribed, replyDraft(320)),
  "2097:28775": claimFixture(9303, decided),
  "2097:28775.s379": claimFixture(9303, decided, { scrollY: 379 }),
};
