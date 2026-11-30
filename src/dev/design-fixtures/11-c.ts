import { SavedAddress, flatAndLandmark } from "@/lib/addresses";
import type { PendingEdit } from "@/lib/listing-edit";
import type { Category } from "@/lib/types";
import { PS5_CATEGORY, ps5, session } from "./11-common";
import type { DevFixture } from "./registry";

/**
 * Section 11, group C (ENG-436): edit category, edit product details, what comes with it. Every write under these is
 * refused by the design fixture (409); never tap a sub-category row, a search result or "Update product".
 */

const icon = { dark_icon: null, light_icon: null, main_icon: "" };

/** "Photo, video & production"'s children, in 2095:23240's order. No slug: the title is the row's name as drawn. */
const PHOTO_SUBS = ["Cameras", "Camera lenses", "Lighting", "Drones", "Gimbals & stabilisers", "Other"].map(
  (title, i) => ({ ...icon, id: 4201 + i, order_id: i + 1, title })
);

/**
 * The 11 parents of 2095:23112, in its row order (labels from its JSON). The slugs are taxonomy v2's, so
 * `CategoryIcon` draws the app glyph and `categoryDisplayName` the label. Gaming carries the PS5's sub-category
 * (`PS5_CATEGORY`, which 2168:31492 / 31577 share).
 */
const PARENTS: [string, string, number][] = [
  ["Electronics & computing", "electronics-computing", 40],
  ["Photo, video & production", "photo-video-production", 42],
  ["Audio, music & DJ", "audio-music-dj", 43],
  ["Gaming, VR & emerging tech", "gaming-vr-emerging-tech", PS5_CATEGORY.parent.id!],
  ["Fitness & sports", "fitness-sports", 44],
  ["Furniture", "furniture", 45],
  ["Machines, tools & equipment", "machines-tools-equipment", 46],
  ["Fashion & accessories", "fashion-accessories", 47],
  ["Events & celebrations", "events-celebrations", 48],
  ["Books", "books", 49],
  ["Baby & kids", "baby-kids", 50],
];

export const CATEGORIES: Category[] = PARENTS.map(([title, slug, id], index) => ({
  ...icon,
  id,
  slug,
  homepage_order_id: 0,
  order_id: index + 1,
  title,
  subcategories:
    slug === "photo-video-production"
      ? PHOTO_SUBS
      : slug === "gaming-vr-emerging-tech"
      ? [{ ...icon, id: PS5_CATEGORY.id, slug: PS5_CATEGORY.slug, order_id: 1, title: PS5_CATEGORY.title }]
      : [],
}));

/** The PS5's saved pickup: the listing's pin and flat line equal it, so PickupField draws the "Edit flat or landmark" link. */
export const PICKUP_ADDRESS: SavedAddress = {
  id: 5301,
  address: "Flat 4B, 12th Main, Indiranagar, Bengaluru",
  address_line_1: "Flat 4B",
  address_line_2: "12th Main",
  locality: "Indiranagar, Bengaluru",
  address_type: "home",
  label: "",
  coordinates: { lat: 12.9719, long: 77.6412 },
  is_default: true,
  postal_code: "560038",
};

/** "Waiting: price and deposit. Customers still see the earlier version." (`pendingLine`), and the boxes show these values. */
export const PENDING_PRICE_DEPOSIT: PendingEdit = {
  state: "flagged",
  fields: ["rate", "security_deposit"],
  changes: {
    rate: "1500",
    plans: [
      { unit: "day", price: "1500", min: 1 },
      { unit: "week", price: "7000", min: 1 },
    ],
    security_deposit: "5000",
  },
  flag_reasons: [],
};

/** 2096:25867 / 26057: the change waiting, both prompts, "Someone else" as the contact. */
const aboutData = {
  ...ps5,
  model_name: "CFI-2008",
  description:
    "PS5 Slim disc edition with two DualSense controllers, FIFA 24 and an HDMI cable. Comes in its original box.",
  usage_description: "Plug into any TV with HDMI and sign in with your own PSN account. Please don’t update the firmware.",
  security_deposit: "5000",
  quantity: 1,
  location: "Indiranagar",
  coordinates: PICKUP_ADDRESS.coordinates,
  full_address: flatAndLandmark(PICKUP_ADDRESS),
  pending_edit: PENDING_PRICE_DEPOSIT,
  rate_needs_confirming: true,
  worth: null,
  not_delivered: false,
  isOwnerContact: false,
  contact_name: "Arjun Mehta",
  contact_number: "+919876543210",
};

const aboutProduct: DevFixture = {
  route: "EditAboutProduct",
  params: { data: aboutData },
  responses: { "GET /my/addresses/": [PICKUP_ADDRESS] },
  session,
};

const liveItems = { included_items: [], handover_only_items: [] };

export const fixtures: Record<string, DevFixture> = {
  "2095:23112": {
    route: "EditCategory",
    params: { name: ps5.name, categoryId: null, pending: null, liveItems },
    responses: { "GET /category/": CATEGORIES },
    session,
  },
  // F+seed: "Camera lenses" draws busy. The seed sends nothing (the save guard holds while a row is busy).
  "2095:23240": {
    route: "EditSubCategories",
    params: {
      name: ps5.name,
      category: "Photo, video & production",
      subcategories: PHOTO_SUBS,
      categoryId: null,
      pending: null,
      liveItems,
      design: { saving: "Camera lenses" },
    },
    responses: { "GET /category/": CATEGORIES },
    session,
  },
  "2096:25867": aboutProduct,
  // The full-scroll frame: the integrator swipes to Description, the plans and the contact.
  "2096:26057": aboutProduct,
  "2168:31577": {
    route: "EditIncludedItems",
    params: {
      data: {
        ...ps5,
        category: PS5_CATEGORY,
        included_items: ["PS5 console", "DualSense controller", "HDMI cable", "Power cable", "Second controller"],
        handover_only_items: ["Screen wipe"],
        pending_edit: null,
      },
    },
    responses: {
      [`GET /category/${PS5_CATEGORY.id}/checklist/`]: {
        included_items: ["PS5 console", "DualSense controller", "HDMI cable", "Power cable"],
        extra_items: ["Second controller", "Vertical stand"],
        handover_only_items: ["Screen wipe"],
      },
    },
    session,
  },
};
