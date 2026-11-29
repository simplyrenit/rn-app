import type { MyDetailsResponse } from "@/lib/my-details";
import type { BackendProduct } from "@/lib/types";
import { Image } from "react-native";

/** Shared section 11 data (plan §1). Every value is visibly fake. `firebase_uid` is empty so Firestore stays off. */

const uri = (asset: number) => Image.resolveAssetSource(asset)?.uri ?? "";

export const PHOTOS = {
  ps5: uri(require("../assets/03a/ps5-with-fifa.jpg")),
  quest: uri(require("../assets/03a/meta-vr-glasses.jpg")),
  wilson: uri(require("../assets/03a/wilson-pro-staff-97-tennis-racket.jpg")),
  carvaan: uri(require("../assets/03a/saregama-carvaan-radio.jpg")),
  boxingBag: uri(require("../assets/03a/boxing-bag.jpg")),
};

/** An individual owner in Indiranagar, Bengaluru, with a phone (so `isOwnerContact` can hold). */
export const owner: MyDetailsResponse = {
  username: "rahul_ps5",
  firebase_uid: "",
  email: "rahul.verma@example.com",
  first_name: "Rahul",
  last_name: "Verma",
  phone: "+919845012345",
  country: "IN",
  image: null,
  addresses: [],
  business_name: null,
  account_type: "user",
  merchant_approval_status: null,
  coordinates: { lat: 12.9719, long: 77.6412 },
  timezone: "Asia/Kolkata",
  email_verified: true,
  phone_verified: true,
  business_verified: false,
  currency: "INR",
  bills_to_business: false,
  billing_as_business: false,
};

export const session = { user: owner };

/** The 2094 frames were drawn before ENG-454 with four rows: a listing with no sub-category has no "What comes with it". */
export type Product = Omit<BackendProduct, "category"> & { category: BackendProduct["category"] | null };

export const ps5: Product = {
  name: "ps5-with-fifa-24",
  title: "PS5 with FIFA 24",
  description: "PS5 disc edition with FIFA 24 and two DualSense controllers. Plugs into any TV with HDMI.",
  usage_description: "Weekend gaming at home",
  security_deposit: "5000",
  category: null,
  moderation_labels: [],
  status: "live",
  flag_reasons: [],
  waits_for_text: null,
  pending_edit: null,
  quantity: 1,
  // Set, with the price confirmed: no 2093/2094/2168 frame draws a prompt on it.
  worth: "45000",
  rate_needs_confirming: false,
  included_items: [],
  handover_only_items: [],
  not_delivered: false,
  rate_unit: "day",
  plans: [
    { unit: "day", price: "1500", min: 1 },
    { unit: "week", price: "7000", min: 1 },
  ],
  min_days: 1,
  condition: "good",
  rate: "1500",
  currency: "INR",
  coordinates: { lat: 12.9719, long: 77.6412 },
  images: [PHOTOS.ps5, PHOTOS.ps5, PHOTOS.ps5],
  location: "Indiranagar, Bengaluru",
  full_address: "Flat 4B, 12th Main",
  cover_image: PHOTOS.ps5,
  brand_name: "Sony",
  model_name: "PlayStation 5",
  contact_name: "Rahul Verma",
  contact_number: owner.phone,
  blocked_dates: [],
};

/** 2168:31492 and 2168:31577 draw the same sub-category, so the edit row and the checklist match. */
export const PS5_CATEGORY = {
  id: 412,
  slug: "gaming-consoles",
  title: "Gaming consoles",
  parent: { id: 41, slug: "gaming-vr-emerging-tech", title: "Gaming, VR & emerging tech" },
};
