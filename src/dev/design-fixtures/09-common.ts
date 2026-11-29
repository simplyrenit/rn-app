import type { Capture, Captures, ShotList } from "@/lib/capture";
import type { MyDetailsResponse } from "@/lib/my-details";
import type { BookingShop } from "@/lib/shop-booking";
import { Image } from "react-native";

/**
 * What every section-09 fixture shares (ENG-434): the shop it is signed in as, the Get help read, a shop booking built
 * from overrides, and the capture reads (shot list and both sides' sets) the day-of screens make. Groups A, B and C
 * import this module only, never each other's files.
 *
 * Every 09 frame is a design session: every write gets the interceptor's 409, so no courier order, early-return answer,
 * claim, no-show report or code reaches QA.
 */

/** The shop the 09 frames are signed in as. `design_` username so the capture queue's account key is never a real one. */
export const shopUser: MyDetailsResponse = {
  username: "design_mumbai_gear_hub",
  firebase_uid: "",
  email: "design@example.com",
  first_name: "Mumbai Gear",
  last_name: "Hub",
  phone: "+91 98200 12345",
  country: "IN",
  image: null,
  addresses: [],
  business_name: "Mumbai Gear Hub",
  account_type: "merchant",
  merchant_approval_status: "approved",
  coordinates: { lat: 19.1136, long: 72.8697 },
  timezone: "Asia/Kolkata",
  email_verified: true,
  phone_verified: true,
  business_verified: true,
  currency: "INR",
  bills_to_business: false,
  billing_as_business: false,
};

/** "2026-11-23T10:05:00+05:30": the frames' dates are Nov 2026, in IST. */
export const at = (day: string, time: string) => `2026-11-${day}T${time}:00+05:30`;

/** The Get help row's sub-line, "Renit's desk: Every day, 8 am to midnight" (`parseHelp`). */
export const help = {
  desk: { open: "08:00", close: "00:00", is_open_now: true, text: "Every day, 8 am to midnight" },
  requests: [],
};

/**
 * Bundled tiles. Jest resolves no asset source and the registry loads this module in tests, so a missing one reads as
 * "". The grey tile is the frames' flat #F2F2F2 photo; the radio and VR tiles are 3x crops of 2096:26964 / 2096:27377
 * (Figwright was not connected for `save_image_fills`).
 */
export const asset = (source: number): string => pathUri(Image.resolveAssetSource(source)?.uri ?? "");

/**
 * Metro serves a dev asset as `…/assets/?unstable_path=<file>&…`, and the capture tiles cache by the URL before its
 * query (signed URLs, `sets.tsx`), so every bundled tile would share one cache entry and show whichever loaded first.
 * Metro serves the same file at `…/assets/<file>?…`, which gives each tile its own key.
 */
const pathUri = (uri: string): string => {
  const m = uri.match(/^(.*\/assets\/)\?unstable_path=([^&]*)&?(.*)$/);
  return m ? `${m[1]}${decodeURIComponent(m[2]).replace(/^\.\//, "")}?${m[3]}` : uri;
};
export const GREY_TILE = asset(require("../assets/09a/design-grey-tile.png"));
export const RADIO_TILE = asset(require("../assets/09a/design-radio-tile.png"));
export const VR_TILE = asset(require("../assets/09a/design-vr-tile.png"));

/** The kit's six shots, as every 09 set draws them. */
export const SHOTS: ShotList["shots"] = [
  { key: "front", label: "Front", hint: "" },
  { key: "back", label: "Back", hint: "" },
  { key: "left", label: "Left side", hint: "" },
  { key: "right", label: "Right side", hint: "" },
  { key: "marks", label: "Marks and wear", hint: "" },
  { key: "label", label: "Label or serial number", hint: "" },
];

export const shotList = (included: string[], over: Partial<ShotList> = {}): ShotList => ({
  shots: SHOTS,
  video_hint: "Walk round it slowly",
  included_items: included,
  video_required: true,
  included_items_source: "listing",
  id_match_required: false,
  ...over,
});

/** One side's complete set on the server: every shot as `photo`, the video, the checklist as given. */
export const capture = (
  moment: Capture["moment"],
  side: Capture["side"],
  photo: string,
  checklist: Capture["checklist"],
  takenAt: string
): Capture => ({
  moment,
  side,
  recorded_by_other_side: false,
  shots: SHOTS.map((shot) => ({ key: shot.key, label: shot.label, url: photo, taken_at: takenAt })),
  video: { url: "https://example.invalid/design-video.mp4", taken_at: takenAt },
  checklist,
  id_match_ticked: null,
  missing: [],
  complete: true,
  completed_at: takenAt,
});

export const ticked = (items: string[], unticked: string[] = []) => items.map((item) => ({ item, ticked: !unticked.includes(item) }));

export const noCaptures: Captures = {
  handover: { owner: null, customer: null },
  return: { owner: null, customer: null },
};

/** The reads of a shop booking screen: the booking, Get help, and (when given) the shot list and both sides' sets. */
export const shopBooking = (
  b: BookingShop,
  extra: { list?: ShotList; captures?: Captures; more?: Record<string, unknown> } = {}
): Record<string, unknown> => ({
  [`GET /shop/bookings/${b.number}/`]: b,
  "GET /help/": help,
  ...(extra.list ? { [`GET /bookings/${b.number}/shot-list/`]: extra.list } : {}),
  [`GET /bookings/${b.number}/captures/`]: extra.captures ?? noCaptures,
  ...extra.more,
});

const money: BookingShop["money"] = {
  rate: "1200",
  rent: "3600",
  delivery_fee: "0",
  fee_shown: "400",
  fee_charged: "400",
  you_earn: "3200",
  deposit: "15000",
  deposit_state: "paid",
  deposit_ask_at: null,
  deposit_due_at: null,
  rent_pay_minutes: null,
  rent_due_at: null,
  payout: null,
};

/** A shop booking with every field a screen reads; each frame overrides what it draws. */
export const booking = (over: Partial<BookingShop> & Pick<BookingShop, "number" | "product" | "customer">): BookingShop => ({
  bill_to: null,
  stage: "ready",
  ring_state: "",
  exit: "",
  exit_reason: "",
  is_open: true,
  first_day: "2026-11-23",
  last_day: "2026-11-24",
  days: 1,
  delivery_mode: "pickup",
  units: { in_use: 0, quantity: 1 },
  money,
  answered: null,
  window: null,
  window_request: null,
  return_by: null,
  day: {
    call_number: null,
    call_from: null,
    my_status: "",
    their_status: "",
    no_show_from: null,
    handover_code: null,
    return_code: null,
  },
  captures: { handover: { mine: false, theirs: false }, return: { mine: false, theirs: false } },
  can: ["get_help"],
  timeline: [],
  created_at: at("20", "09:00"),
  server_time: at("23", "10:00"),
  ...over,
});
