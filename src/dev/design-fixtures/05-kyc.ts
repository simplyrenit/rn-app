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
const session = { user: asha };

const kyc = (over: Partial<KycStatusResponse>): KycStatusResponse => ({
  kyc_status: "none",
  case_ref: null,
  business_verified: false,
  business_verified_at: null,
  reason_code: null,
  next_action: null,
  updated_at: null,
  ...over,
});
const STATUS = "GET /kyc/merchant/status/";

// The intro's 1734pt scroll (30670): the first screen, then two crops covering content 734 to 1734 (max scroll 1112).
const intro = (scrollY?: number): DevFixture => ({
  route: "KycIntro",
  params: { source: "booking", ...(scrollY ? { design: { scrollY } } : {}) },
  responses: {},
  session,
});

const details = (design: object): DevFixture => ({ route: "KycDetails", params: { design }, responses: {}, session });

export const fixtures: Record<string, DevFixture> = {
  "2089:30670": intro(),
  "2089:30670.s734": intro(734),
  "2089:30670.s1112": intro(1112),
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
};
