import { type CaptureDraft, type ShotList, captureId } from "@/lib/capture";
import { asha } from "./07-common";
import type { DevFixture } from "./registry";

/**
 * Section 07, G5 (ENG-432 pass 2): the customer's return capture (2089:25925 … 26263, 2168:30597 … 30842). The intro
 * reads the shot list; every other frame opens on a seeded record (`drafts`, drafts.ts): never queued, stored or
 * uploaded, and the screen asks for no location for it. The code step's digits and "sent to" are dev seeds
 * (`design.code`, `design.sentTo`): the real path is `startPhoneFallback`, a write. No write is listed, so Start, Done,
 * Confirm their set, Send a new code and the shutters reach nothing (409). No photo is drawn, so no asset is bundled.
 */

const NUMBER = "RN-24831";
// A `design_` username, so the capture queue's account key on the phone is never a real one.
const session = { user: { ...asha, username: "design_asha_mehta" } };
const TAKEN = "2026-10-26T11:40:00.000Z";

const list = (video = true): ShotList => ({
  shots: [
    { key: "front", label: "Front", hint: "" },
    { key: "back", label: "Back", hint: "" },
    { key: "left", label: "Left side", hint: "" },
    { key: "right", label: "Right side", hint: "" },
    { key: "marks", label: "Marks and wear", hint: "Close-up of every scratch, dent or crack. If there is none, show the most-used part." },
    { key: "label", label: "Label or serial number", hint: "" },
  ],
  video_hint: "If the item switches on, show it working. If not, move slowly around every side.",
  included_items: ["The item itself", "Charger or power cable", "Other cables", "Case, bag or box", "Manual and small parts"],
  video_required: video,
  id_match_required: false,
});

const file = (name: string, up = false) => ({ uri: `file:///design/${name}.jpg`, taken_at: TAKEN, url: up ? `https://example.invalid/${name}.jpg` : null });
// 0:14 and 38 MB as `videoLabel` writes them (MiB).
const VIDEO = { uri: "file:///design/video.mp4", taken_at: TAKEN, url: null, seconds: 14, bytes: 38 * 1024 * 1024 };

/** The customer's return record: the first `taken` shots (the first `up` of them on the bucket), and the rest as given. */
const draft = (l: ShotList, taken: number, over: Partial<CaptureDraft> = {}, up = 0): CaptureDraft => ({
  id: captureId(NUMBER, "return", "customer"),
  number: NUMBER,
  moment: "return",
  side: "customer",
  forOther: false,
  list: l,
  shots: Object.fromEntries(l.shots.slice(0, taken).map((s, i) => [s.key, file(s.key, i < up)])),
  video: null,
  checklist: l.included_items.map((item) => ({ item, ticked: true })),
  idMatch: false,
  sealed: false,
  done: false,
  awaitingCode: false,
  error: null,
  shooting: null,
  refusedAt: null,
  generic: false,
  ...over,
});

/** `extra` is merged into the route params (`forOther`, `courier`, the dev `design` seeds). */
const capture = (drafts: CaptureDraft[], l: ShotList, extra: object = {}): DevFixture => ({
  route: "Capture",
  params: { number: NUMBER, moment: "return", role: "customer", title: "Bluetooth speaker · SkyHire Rentals", ...extra },
  responses: { [`GET /bookings/${NUMBER}/shot-list/`]: l },
  session,
  drafts,
});

const UNTICKED = ["Other cables", "Manual and small parts"];
/** "What's included" on a courier return: three of five ticked, the seal's number typed, so Done is live. */
const checklist = (l: ShotList, scrollY?: number) =>
  capture(
    [
      draft(l, 6, {
        video: l.video_required ? VIDEO : null,
        courier: true,
        sealNumber: "R-1042",
        checklist: l.included_items.map((item) => ({ item, ticked: !UNTICKED.includes(item) })),
      }),
    ],
    l,
    scrollY ? { design: { scrollY } } : {}
  );

/** Done walking, 3 files on the bucket. */
const uploading = (l: ShotList) => capture([draft(l, 6, { video: l.video_required ? VIDEO : null, sealed: true }, 3)], l);

/** The shop's phone failed: this phone recorded the shop's set, it is all up, and the shop reads out the code. */
const code = (l: ShotList) =>
  capture(
    [
      draft(l, 6, {
        id: captureId(NUMBER, "return", "owner"),
        side: "owner",
        forOther: true,
        video: l.video_required ? { ...VIDEO, url: "https://example.invalid/video.mp4" } : null,
        sealed: true,
        done: true,
        awaitingCode: true,
      }, 6),
    ],
    l,
    // `other` is left out, so the screen says "the shop".
    { forOther: true, design: { code: "482173", sentTo: "+91 98••• ••410" } }
  );

// `camera: "on"` (camera-off.tsx's dev seed): the frames draw no camera-off notice, and the iOS rig has the camera denied.
const intro = (l: ShotList, scrollY?: number): DevFixture => capture([], l, { design: { camera: "on", ...(scrollY ? { scrollY } : {}) } });

export const fixtures: Record<string, DevFixture> = {
  // capture · intro (return). Body 850 over 628 visible: one crop at the end.
  "2089:25925": intro(list()),
  "2089:25925.s222": intro(list(), 222),
  // The same with no video asked (ENG-451): "Six photos of the item", no video row. Body 781.
  "2168:30597": intro(list(false)),
  "2168:30597.s153": intro(list(false), 153),
  // The walk (camera UI; the system camera opens only on a tap): photo 5 of 6, and the video.
  "2089:26022": capture([draft(list(), 4)], list()),
  "2089:26079": capture([draft(list(), 6)], list()),
  // What's included, courier return with the seal. Body 674: one crop.
  "2089:26132": checklist(list()),
  "2089:26132.s46": checklist(list(), 46),
  "2168:30842": checklist(list(false)),
  "2089:26215": uploading(list()),
  "2168:30764": uploading(list(false)),
  "2089:26263": code(list()),
  "2168:30795": code(list(false)),
};
