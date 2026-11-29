import type { CaptureDraft, ShotList } from "@/lib/capture";
import type { DevFixture } from "./registry";
import { SHOTS, shopUser, shotList } from "./09-common";

/**
 * Section 09, group B (ENG-434): the shop's capture, its intro and its checklist (capture-owner). The checklist frames
 * open on a seeded record (`drafts`, drafts.ts): never queued, stored or uploaded, and the screen asks for no location.
 * Every write is refused by the interceptor, so a press on these screens reaches nothing.
 */

const NUMBER = "RN-24812";

const INCLUDED = ["Remote controller", "3 batteries", "Charging hub", "Carry case"];
const USED_UP = ["Spare propellers ×2", "Lens cleaning wipes"];

const list = (over: Partial<ShotList> = {}): ShotList => shotList(INCLUDED, { id_match_required: true, ...over });

const TAKEN = "2026-11-23T05:40:00.000Z";
// Never uploaded or read: the checklist draws a tick for a shot taken, not the photo.
const file = (name: string) => ({ uri: `file:///design/${name}.jpg`, taken_at: TAKEN, url: null });

/** The shop's own handover record, every shot and the 0:14 video taken, every item ticked, the ID tick still to make. */
const draft = (l: ShotList): CaptureDraft => ({
  id: `${NUMBER}:handover:owner`,
  number: NUMBER,
  moment: "handover",
  side: "owner",
  forOther: false,
  list: l,
  shots: Object.fromEntries(SHOTS.map((s) => [s.key, file(s.key)])),
  // 38 MB as `sizeLabel` counts it (MiB).
  video: { uri: "file:///design/video.mp4", taken_at: TAKEN, url: null, seconds: 14, bytes: 38 * 1024 * 1024 },
  checklist: [...l.included_items, ...(l.handover_only_items ?? [])].map((item) => ({ item, ticked: true })),
  idMatch: false,
  sealed: false,
  done: false,
  awaitingCode: false,
  error: null,
  shooting: null,
  refusedAt: null,
  generic: false,
});

/** The customer's phone can't record: the shop records Kabir's set on its own phone (forOther). */
const intro = (l: ShotList, scrollY?: number): DevFixture => ({
  route: "Capture",
  params: {
    number: NUMBER,
    moment: "handover",
    role: "owner",
    forOther: true,
    title: "DJI Mini 4 Pro · Kabir",
    other: "Kabir",
    ...(scrollY ? { design: { scrollY } } : {}),
  },
  responses: { [`GET /bookings/${NUMBER}/shot-list/`]: l },
  session: { user: shopUser },
});

const checklist = (l: ShotList, scrollY?: number): DevFixture => ({
  route: "Capture",
  params: {
    number: NUMBER,
    moment: "handover",
    role: "owner",
    forOther: false,
    title: "DJI Mini 4 Pro · Kabir",
    other: "Kabir",
    id_match: true,
    id_match_name: "Kabir Arora",
    id_verified: true,
    ...(scrollY ? { design: { scrollY } } : {}),
  },
  responses: { [`GET /bookings/${NUMBER}/shot-list/`]: l },
  session: { user: shopUser },
  drafts: [draft(l)],
});

const noVideo = list({ video_required: false });
const usedUp = list({ handover_only_items: USED_UP });

export const fixtures: Record<string, DevFixture> = {
  // capture-owner · intro, customer's phone can't record (body 982: one crop, [734, 982]).
  "2095:23972": intro(list()),
  "2095:23972.s360": intro(list(), 360),
  // The same with no video asked (ENG-451): the code drops the video row and says "Six photos of the item".
  "2168:30679": intro(noVideo),
  "2168:30679.s291": intro(noVideo, 291),
  // The iOS rig has the camera denied for the app, so CameraOffNotice (behaviour) pushes the intro down 140 (with the
  // video) or 120 (without): these reach the frames' last crop there. Android (camera not denied) uses .s360 / .s291.
  "2095:23972.s500": intro(list(), 500),
  "2168:30679.s411": intro(noVideo, 411),
  // capture-owner · what's included, ID check (one screen: 628–713 sits under the bar's paint).
  "2095:24071": checklist(list()),
  // The same with the used-up items (ENG-451/453).
  "2168:30910": checklist(usedUp),
  "2168:30910.s256": checklist(usedUp, 256),
};
