import type { MyDetailsResponse } from "@/lib/my-details";
import type { UnlockState } from "@/lib/unlock";

// Shared by the section 14 fixture files (14.ts, 14-support.ts, 14-request.ts). Copies of 13.ts's customer and
// unlock state: 13.ts exports neither and belongs to ENG-438.

/** The signed-in customer of every section 14 fixture. `firebase_uid` is empty so chat's Firestore stays off. */
export const riya: MyDetailsResponse = {
  username: "riya_sharma",
  firebase_uid: "",
  email: "riya.sharma@gmail.com",
  first_name: "Riya",
  last_name: "Sharma",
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

/** Answered unlocked, so nothing under a fixture opens UnlockSheet (which sends a real Firebase SMS). */
export const unlocked: UnlockState = {
  unlocked: true,
  unlocked_until: "2099-01-01T00:00:00Z",
  phone_masked: "+91 ••••• ••210",
  minutes: 30,
};
