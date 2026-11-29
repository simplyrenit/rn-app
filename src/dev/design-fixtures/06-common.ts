import type { BookingCustomer } from "@/lib/booking";
import type { MyDetailsResponse } from "@/lib/my-details";
import { Image } from "react-native";
import { booking as booking05 } from "./05-booking";

// ENG-431: what the three section-06 sub-files share (plan, Step 0). Additive only: G2 (06-dayof.ts) and G3
// (06-courier.ts) import these, so no export here changes its signature.

// `?.`: jest maps images to a stub that resolveAssetSource cannot resolve.
export const photo = (asset: number) => Image.resolveAssetSource(asset)?.uri ?? "";

// The renter, as in 05: not a merchant, `firebase_uid` empty keeps chat's Firestore off, coordinates set so no
// distance line asks the device for its location.
export const asha: MyDetailsResponse = {
  username: "asha_mehta",
  firebase_uid: "",
  email: "asha.mehta@gmail.com",
  first_name: "Asha",
  last_name: "Mehta",
  phone: "+91 98450 24831",
  country: "IN",
  image: null,
  addresses: [],
  business_name: null,
  account_type: "user",
  merchant_approval_status: null,
  coordinates: { lat: 12.9716, long: 77.6412 },
  timezone: "Asia/Kolkata",
  email_verified: true,
  phone_verified: true,
  business_verified: false,
  currency: "INR",
  bills_to_business: false,
  billing_as_business: false,
};
export const session = { user: asha };

/** Thu 22 Oct, 4:50 pm IST, the 05 clock. Every fixture still sets its own `server_time` where the frame needs one. */
export const SERVER_TIME = "2026-10-22T11:20:00Z";
export const NUMBER = "RN-24831";

// Renit's desk, as `helpRowSub` prints it: "Renit's desk: Every day, 8 am to midnight" (same body as 05-booking).
export const HELP = { desk: { open: "08:00", close: "24:00", is_open_now: true, text: "Every day, 8 am to midnight" }, requests: [] };

/** One customer booking (05-booking's builder, read-only): the speaker from SkyHire, Sat 24 – Mon 26 Oct, self
 * pickup, ₹99 paid by UPI. MONEY: `pay_now: null`, no `checkout_url`; never pass `pay` in a route. */
export const booking = (over: Partial<BookingCustomer> = {}, money: Partial<BookingCustomer["money"]> = {}): BookingCustomer =>
  booking05(over, money);
