import type { PendingEdit } from "@/lib/listing-edit";
import { openBookingMessage } from "@/lib/listing-status";
import type { DevFixture } from "./registry";
import { fixtures as b } from "./11-b";
import { fixtures as c } from "./11-c";
import { PHOTOS, PS5_CATEGORY, type Product, ps5, session } from "./11-common";

/** Design fixtures for Figma section 11, keyed by frame id (registry.ts). */

/** "Being checked: price. Customers still see the earlier version." (`pendingLine`). */
const PENDING_PRICE: PendingEdit = { state: "checking", fields: ["rate"], changes: { rate: "1500" }, flag_reasons: [] };

/** A listing on the shelf, priced by the day: only what the frame shows differs from the PS5. */
const listing = (name: string, title: string, rate: string, photo: string | null, more: Partial<Product>): Product => ({
  ...ps5,
  name,
  title,
  rate,
  plans: rate ? [{ unit: "day", price: rate, min: 1 }] : [],
  cover_image: photo as string,
  images: photo ? [photo] : [],
  ...more,
});

const wilson = listing("wilson-pro-staff-racquet", "Wilson Pro Staff racquet", "250", PHOTOS.wilson, {
  status: "flagged",
  // `staff_rejected` is what `flagLine` turns into "Needs a change: … Edit it and we will look again.".
  flag_reasons: [{ code: "staff_rejected", text: "The photos show a different racquet." }],
});

/** 2093:22122 / 22300: one of each status, each with only the lines its tile draws. */
const SHELF: Product[] = [
  { ...ps5, pending_edit: PENDING_PRICE },
  listing("meta-quest-3-vr-headset", "Meta Quest 3 VR headset", "900", PHOTOS.quest, { status: "checking" }),
  wilson,
  listing("saregama-carvaan", "Saregama Carvaan", "300", PHOTOS.carvaan, { status: "paused" }),
  // "Confirm your price" and "Add its worth": `worth` null on purpose (undefined says nothing).
  listing("boxing-bag-with-stand", "Boxing bag with stand", "2100", PHOTOS.boxingBag, {
    rate_needs_confirming: true,
    worth: null,
    // 2093:22300 prices it by the week.
    plans: [{ unit: "week", price: "2100", min: 1 }],
  }),
  // A dashboard draft with no photo and no price: "Needs photos" only.
  listing("studio-light-kit", "Studio light kit", "", null, { status: "draft" }),
];

const shelf = { "GET /my/products/": { results: SHELF, links: { next: null } } };
const productRead = (product: Product) => ({ "GET /my/products/*/": product });
const withPendingPrice = { ...ps5, pending_edit: PENDING_PRICE };

export const fixtures: Record<string, DevFixture> = {
  ...b,
  ...c,
  "2093:22122": { route: "myProducts", responses: shelf, session },
  // The full-scroll frame: the integrator swipes to the Boxing bag / Studio light kit row.
  "2093:22300": { route: "myProducts", responses: shelf, session },
  "2093:22478": { route: "myProducts", responses: { "GET /my/products/": { results: [], links: { next: null } } }, session },
  "2094:23609": { route: "editProduct", params: { id: ps5.name }, responses: productRead(withPendingPrice), session },
  "2094:23693": { route: "editProduct", params: { id: wilson.name }, responses: productRead(wilson), session },
  // No product read: the 404 is "Product not found".
  "2094:23771": { route: "editProduct", params: { id: ps5.name }, responses: {}, session },
  "2094:23806": {
    route: "editProduct",
    params: { id: ps5.name, design: { sheet: "archive" } },
    responses: productRead(withPendingPrice),
    session,
  },
  "2094:23925": {
    route: "editProduct",
    params: { id: ps5.name, design: { sheet: "archive", archiveBlocked: openBookingMessage(["RN-24831"]) } },
    responses: productRead(withPendingPrice),
    session,
  },
  // ENG-454: a sub-category, so the "What comes with it" row shows. Its id must match 2168:31577's checklist (11-c).
  "2168:31492": {
    route: "editProduct",
    params: { id: ps5.name },
    responses: productRead({
      ...withPendingPrice,
      category: PS5_CATEGORY,
    }),
    session,
  },
};
