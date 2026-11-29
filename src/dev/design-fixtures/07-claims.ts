import type { EvidencePhoto } from "@/components/handover/photo-row";
import type { BookingShop } from "@/lib/shop-booking";
import { fixtures as s09c } from "./09-c";
import { HELP, booking, photo, session } from "./07-common";
import type { DevFixture } from "./registry";

/**
 * ENG-432 G4 (pass 2): the customer's report (07 2089:25685, 25743, 25800, 25858), the customer's claims (33797, 33857,
 * 33929, 33989) and the two report-confirm sheets on the claim (34117) and on the shop's report a problem (34192).
 *
 * Every fixture is a design session, so every read is served here or refused, and nothing reaches QA: a report, a reply
 * or a claim is a POST and gets the interceptor's 409. Never tap "Tell Renit", "Report it", "Send reply" or "Send to
 * Renit" on a device. MONEY: the one booking body is 07-common's (`pay_now: null`, no `checkout_url`).
 *
 * Clocks are IST and picked so the code's own words print the frame's: `momentLabel` drops the day only for today,
 * `deadlineLabel` says "tomorrow" for the next day and "on Tue 27 Oct" further out.
 */

// The frames' radio (the 04 speaker asset, as 07-fault uses it). One image throughout: the evidence strip caches by the
// URL before its query, so two bundled images would share one cache entry.
const SPEAKER = photo(require("@/dev/assets/04-cart-dates/bluetooth-speaker.png"));
const evidence = (uri: string): EvidencePhoto => ({ uri, url: null });

const at = (day: string, time: string) => `2026-10-${day}T${time}:00+05:30`;

// ---- 25685 / 25743 / 25800 / 25858: the customer's report ---------------------------------------------------------

// The report reads nothing: its sends are the only requests. `camera` pins CameraOffNotice (camera-off.tsx), because the
// iOS rig has the camera denied and the Android phone does not.
const report = (kind: "owner_absent" | "no_show", design: object): DevFixture => ({
  route: "BookingReport",
  params: { number: "RN-24831", kind, role: "customer", design },
  responses: {},
  session,
});

// ---- 33797 / 33857 / 33929 / 33989: the customer's claims on RN-24831 (the speaker from SkyHire, Sat 24 – Mon 26 Oct) --

const claim = (id: number, over: Record<string, unknown>) => ({
  [`GET /claims/${id}/`]: {
    claim: {
      id,
      booking: {
        number: "RN-24831",
        product_title: "Bluetooth speaker",
        first_day: "2026-10-24",
        last_day: "2026-10-26",
        customer: { first_name: "Asha", last_initial: "M" },
        deposit: "3000.00",
      },
      kind: "fault",
      lines: [],
      against: "shop",
      raised_by_role: "customer",
      my_side: "raised",
      statement: "It won't switch on. The power button does nothing, even after charging it overnight.",
      evidence: [SPEAKER, SPEAKER],
      amount_claimed: null,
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

const claimFixture = (id: number, responses: Record<string, unknown>, design?: object): DevFixture => ({
  route: "Claim",
  params: { id, ...(design ? { design } : {}) },
  responses: { "GET /api/help/": HELP, ...responses },
  session,
});

// 33797: the fault Asha reported, open. Sat 24 Oct 5:00 pm: "Sent 4:50 pm", "bring it back by 4:50 pm tomorrow", "until
// 4:50 pm tomorrow", "by the end of tomorrow". The booking is read (still `out`, not extended) for the bring-it-back line.
const FAULT_NOW = at("24", "17:00");
const faultOpen = {
  ...claim(9401, {
    created_at: at("24", "16:50"),
    return_by: at("25", "16:50"),
    reply_due_at: at("25", "16:50"),
    decide_by: at("25", "20:00"),
    server_time: FAULT_NOW,
  }),
  "GET /api/bookings/RN-24831/": booking({ stage: "out", ring_state: "", exit: "", extensions: [], server_time: FAULT_NOW }),
};

// 33857 / 33929 / 34117: SkyHire's damage claim against Asha. Sun 25 Oct: "Sent 6:40 pm", "by the end of tomorrow",
// "by 6:00 pm on Tue 27 Oct".
const damage = {
  kind: "damage",
  against: "customer",
  raised_by_role: "owner",
  my_side: "against",
  statement: "The grille has a dent on the left side that was not there at the handover.",
  evidence: [SPEAKER, SPEAKER, SPEAKER],
  amount_claimed: "1200.00",
  created_at: at("25", "18:40"),
  reply_due_at: at("27", "18:00"),
  decide_by: at("26", "20:00"),
};
const replyForm = claim(9402, { ...damage, can_reply: true, server_time: at("25", "19:00") });
const REPLY = "The dent was there at the handover. It shows in my photo 4, Right side, from Sat 24 Oct.";
// `camera: "on"` keeps CameraOffNotice out of the reply's photo row on the iOS rig (camera denied there).
const replyDraft = (more: object = {}) => ({ reply: REPLY, photos: [evidence(SPEAKER)], camera: "on", ...more });
const replySent = claim(9403, {
  ...damage,
  reply: { text: REPLY, evidence: [SPEAKER], at: at("25", "19:15") },
  server_time: at("25", "19:30"),
});

// 33989: the fault decided, upheld. Wed 28 Oct, so every moment carries its day. The booking is not served: a refund with
// the booking read draws the payments list, which the frame leaves out (the screen still reads it; it gets a 404 here).
const faultDecided = claim(9404, {
  status: "decided",
  decision: "upheld",
  decision_note:
    "The speaker does not switch on in the shop's own test after its return. Your rent and the booking amount come back to you.",
  effects: [
    { kind: "refund", amount: "1199.00", text: "Rent and booking amount, back to your card" },
    { kind: "mark", amount: null, text: "Noted on SkyHire Rentals' record" },
  ],
  reply: {
    text: "It worked when it left the shop. We tested it with the customer at the handover.",
    evidence: [],
    at: at("26", "10:05"),
  },
  created_at: at("24", "16:50"),
  reply_due_at: at("25", "16:50"),
  decide_by: at("25", "20:00"),
  decided_at: at("27", "11:20"),
  server_time: at("28", "10:00"),
});

// ---- 34192: the shop's report-confirm sheet, on 09's filled report a problem with the customer named Aarav ---------

const shopReport = (): DevFixture => {
  const base = s09c["2097:28524"];
  const key = Object.keys(base.responses).find((k) => k.includes("/shop/bookings/")) as string;
  const shopBooking = base.responses[key] as BookingShop;
  return {
    ...base,
    params: { ...(base.params as { design?: object }), design: { ...(base.params as { design?: object }).design, confirm: true } },
    responses: { ...base.responses, [key]: { ...shopBooking, customer: { ...shopBooking.customer, first_name: "Aarav" } } },
  };
};

export const fixtures: Record<string, DevFixture> = {
  "2089:25685": report("owner_absent", { camera: "on" }),
  "2089:25743": report("no_show", { camera: "on", photos: [evidence(SPEAKER)] }),
  "2089:25800": report("owner_absent", { camera: "on", photos: [evidence(SPEAKER)], error: "This opens at 6:30 pm." }),
  "2089:25858": report("owner_absent", { camera: "off" }),
  "2089:33797": claimFixture(9401, faultOpen),
  "2089:33857": claimFixture(9402, replyForm, replyDraft()),
  "2089:33929": claimFixture(9403, replySent),
  "2089:33989": claimFixture(9404, faultDecided),
  // Scrolled near the end, for the crops of the bodies taller than one screen (ENG-430's strips). Measured on the rigs: a
  // body without a bar shows 707 on iOS and 710 on the phone, so 33929 (872) and 33989 (1113) scroll at most 162 and
  // 403 there; 160 and 400 stay under both, so `scrollTo` never clamps. 33857 (952, under a bar) shows 622.
  "2089:33857.s324": claimFixture(9402, replyForm, replyDraft({ scrollY: 324 })),
  "2089:33929.s160": claimFixture(9403, replySent, { scrollY: 160 }),
  "2089:33989.s400": claimFixture(9404, faultDecided, { scrollY: 400 }),
  "2089:34117": claimFixture(9402, replyForm, replyDraft({ confirm: true })),
  "2089:34192": shopReport(),
};
