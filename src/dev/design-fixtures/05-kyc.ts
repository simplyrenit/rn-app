import type { MyDetailsResponse } from "@/lib/my-details";
import type { KycStatusResponse } from "@/lib/types";
import type { DevFixture } from "./registry";

/**
 * Design fixtures for the 05 KYC frames (ENG-430 G2): the intro, the details form and the status screen of a person's
 * ID check. Every state is reached by a seed or a served status: no fixture lists a KYC write (start, resume, withdraw),
 * so a stray tap gets the interceptor's 409. The PANs are the frames' sample text, picked by the `pan` enum in the
 * screen; no PAN is in a fixture or a route param.
 */

// The customer the KYC frames show: a person (so the ID check, not the business one), "Asha Mehta" as the details
// form prints it. `firebase_uid` is empty so chat's Firestore listeners stay off in the session.
const asha: MyDetailsResponse = {
  username: "asha_mehta",
  firebase_uid: "",
  email: "asha.mehta@gmail.com",
  first_name: "Asha",
  last_name: "Mehta",
  phone: "+91 98765 43210",
  country: "IN",
  image: null,
  addresses: [],
  business_name: null,
  account_type: "user",
  merchant_approval_status: null,
  coordinates: { lat: 12.9716, long: 77.5946 },
  timezone: "Asia/Kolkata",
  email_verified: true,
  phone_verified: true,
  business_verified: false,
  currency: "INR",
  bills_to_business: false,
  billing_as_business: false,
};
export const session = { user: asha };

export const kyc = (over: Partial<KycStatusResponse>): KycStatusResponse => ({
  kyc_status: "none",
  case_ref: null,
  business_verified: false,
  business_verified_at: null,
  reason_code: null,
  next_action: null,
  updated_at: null,
  ...over,
});
export const STATUS = "GET /kyc/merchant/status/";

// The intro's 1714pt scroll (30670, edited 2026-11-28: a two-line body): the first screen, then two crops covering
// content 734 to 1714 (max scroll 1714 − 622 = 1092).
const intro = (scrollY?: number): DevFixture => ({
  route: "KycIntro",
  params: { source: "booking", ...(scrollY ? { design: { scrollY } } : {}) },
  responses: {},
  session,
});

const DAY_MS = 86_400_000;
/**
 * 2172:31760's check in force: 12 days left ("Expires in 12 days", Re-verify offered), verified a year before. Counted
 * from the device clock, as `kycValidity` is, so the two dates print relative to today, not the frame's 9 Nov.
 */
const expiringSoon = () => {
  const until = Date.now() + 12 * DAY_MS - 3_600_000; // rounds up to 12 whole days
  return {
    verified_at: new Date(until - 365 * DAY_MS).toISOString(),
    valid_until: new Date(until).toISOString(),
    valid_months: 12,
    can_reverify: true,
  };
};

// The price screen the app kept when Asha left it for the ID check (ENG-447): what "Continue your booking" reopens.
const keptBooking = {
  item: { name: "bluetooth-speaker-skyhire", title: "Bluetooth speaker", cover_image: null, shop_name: "SkyHire Rentals" },
  first_day: "2026-12-04",
  last_day: "2026-12-06",
  delivery_mode: "pickup",
};

const details = (design: object): DevFixture => ({ route: "KycDetails", params: { design }, responses: {}, session });

export const fixtures: Record<string, DevFixture> = {
  "2089:30670": intro(),
  "2089:30670.s734": intro(734),
  "2089:30670.s1092": intro(1092),
  "2089:30754": details({ pan: "own" }),
  "2089:30794": details({ pan: "business", validate: true }),
  "2089:30837": details({ pan: "own", failure: { status: 503, code: "provider_unavailable" } }),
  "2089:30876": details({ pan: "own", busy: true }),
  // "You can try again on 12 Dec": the date prints in the device's locale (region India on the simulator).
  "2089:30920": details({
    failure: {
      status: 429,
      code: "retry_limit",
      details: { max_cases: 3, window_days: 30, retry_at: "2026-12-12T06:30:00Z" },
    },
  }),
  // Just back from DigiLocker: polling serves the same pending body; `still` holds the live line still.
  "2089:30955": {
    route: "KycStatus",
    params: { justReturned: true, source: "booking", design: { still: true } },
    responses: { [STATUS]: kyc({ kyc_status: "pending", case_ref: "kyc_design_30955" }) },
    session,
  },
  "2089:31007": {
    route: "KycStatus",
    params: { source: "booking" },
    responses: { [STATUS]: kyc({ kyc_status: "verified", case_ref: "kyc_design_31007" }) },
    session,
  },
  "2089:31055": {
    route: "KycStatus",
    params: { source: "booking" },
    responses: {
      [STATUS]: kyc({ kyc_status: "rejected", case_ref: "kyc_design_31055", reason_code: "pan_name_mismatch" }),
    },
    session,
  },
  // ENG-446: the dates and checks of the check in force, Re-verify leading in the body, the way back drawn outlined.
  "2172:31760": {
    route: "KycStatus",
    params: { source: "booking" },
    responses: { [STATUS]: kyc({ kyc_status: "verified", case_ref: "kyc_design_31760", ...expiringSoon() }) },
    session,
  },
  // ENG-447: opened by the approval push (no source, no price screen under it); the seed stands in for the kept booking.
  "2186:32051": {
    route: "KycStatus",
    params: { design: { resumeTo: keptBooking } },
    responses: { [STATUS]: kyc({ kyc_status: "verified", case_ref: "kyc_design_32051" }) },
    session,
  },
  // ENG-449: an owner's publish locked on the ID check comes back to the listing.
  "2186:32098": {
    route: "KycStatus",
    params: { source: "listing" },
    responses: { [STATUS]: kyc({ kyc_status: "verified", case_ref: "kyc_design_32098" }) },
    session,
  },
  // ENG-447: a reviewer revoked the check: no case open, a reviewer's reason (not shown), the old case still on file.
  "2186:32141": {
    route: "KycStatus",
    params: {},
    responses: {
      [STATUS]: kyc({ kyc_status: "none", case_ref: "kyc_design_32141", reason_code: "duplicate_identity" }),
    },
    session,
  },
};
