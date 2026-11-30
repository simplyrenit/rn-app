import type { Category, Subcategory } from "@/lib/types";
import { riya } from "./14-common";
import type { DevFixture } from "./registry";

// ENG-439 G3: Request an item (categories, sub-category, form, date picker). Every entry has riya's session (plan
// safety rule 1), so `POST /availability/` is refused with a 409 and no item request reaches QA. The location field
// is seeded, never tapped: it opens LocationModal, which calls Google Places (rule 5).

const session = { user: riya };

const sub = (title: string, slug: string, order: number): Subcategory => ({
  title,
  slug,
  order_id: order,
  main_icon: "",
  dark_icon: null,
  light_icon: null,
});

// 2097:32606's rows, in frame order. The same array is Electronics' sub-categories in the category list, so the
// "projector" search (32557) finds exactly "Projector" and "Projector Screen".
const ELECTRONICS_SUBS: Subcategory[] = [
  ["Electronic accessories", "electronic-accessories"],
  ["Laptops & desktops", "laptop-desktop"],
  ["Phone", "phone"],
  ["Printers & scanners", "printer-scanner"],
  ["Projector", "projector"],
  ["Security & surveillance", "security-surveillance"],
  ["Tablet", "tablet"],
  ["Wearables", "wearables"],
  ["Display & LED Wall", "display-led-wall"],
  ["Projector Screen", "projector-screen"],
  ["Walkie-Talkie", "walkie-talkie"],
  ["Wi-Fi & Networking", "wifi-networking"],
  ["Other", "other"],
].map(([title, slug], index) => sub(title, `electronics-computing-${slug}`, index + 1));

// 2097:32382's sixteen categories, in frame order. Titles and slugs as 03.ts's list (plus Books); the slug resolves
// to the frame's sentence-case name and glyph in lib/category-icons.tsx.
const CATEGORIES: [string, string][] = [
  ["Appliances", "appliances"],
  ["Furniture", "furniture"],
  ["Electronics & Computing", "electronics-computing"],
  ["Photo & Video Production", "photo-video-production"],
  ["Audio, Music & DJ", "audio-music-dj"],
  ["Automobiles & Mobility", "automobiles-mobility"],
  ["Fitness & Sports", "fitness-sports"],
  ["Gaming, VR & Emerging Tech", "gaming-vr-emerging-tech"],
  ["Machines, Tools & Equipment", "machines-tools-equipment"],
  ["Fashion & Accessories", "fashion-accessories"],
  ["Art, Decor & Hobby", "art-decor-hobby"],
  ["Books", "books"],
  ["Events & Celebrations", "events-celebrations"],
  ["Baby & Kids", "baby-kids"],
  ["Health & Medical", "health-medical"],
  ["Travel, Outdoor & Office", "travel-outdoor-office"],
];
const ELECTRONICS = CATEGORIES[2][0];

const categories: Category[] = CATEGORIES.map(([title, slug], index) => ({
  id: 9100 + index,
  slug,
  homepage_order_id: 0,
  dark_icon: null,
  light_icon: null,
  main_icon: "",
  order_id: index + 1,
  title,
  subcategories: title === ELECTRONICS ? ELECTRONICS_SUBS : [],
}));

const categoryList: DevFixture = {
  route: "unavailabilityFormCategories",
  responses: { "GET /category/": categories },
  session,
};

// The form's route is registered as `unavailabilityFormInputs`, while RootStackParamList spells it with a capital U
// (lib/types.ts, not this story's file); DevFixture replaces by the registered name.
const form = (design?: object): DevFixture => ({
  route: "unavailabilityFormInputs" as DevFixture["route"],
  params: { category: ELECTRONICS, subcategory: "Projector", ...(design ? { design } : null) },
  responses: { "GET /category/": categories },
  session,
});

export const fixtures: Record<string, DevFixture> = {
  // request-categories · list
  "2097:32382": categoryList,
  // request-categories · search: the same list; the tester types "projector" (TaxonomyList's query cannot be seeded).
  "2097:32557": categoryList,
  // request-subcategory · Electronics & computing
  "2097:32606": {
    route: "UnavailabilitySubCat",
    params: { category: ELECTRONICS, subcategories: ELECTRONICS_SUBS },
    responses: { "GET /category/": categories },
    session,
  },
  // request-form · empty (Submit disabled). Phone is pre-selected by the screen's own mount effect (behaviour).
  "2097:32751": form(),
  // request-date-picker · range picked: the picker open on today..today+2, built at mount from the device clock.
  "2097:32832": form({ picker: true }),
  // request-form · filled (full scroll). Email prefills riya's address from the session.
  "2097:33083": form({
    productName: "Karcher pressure washer",
    units: "1",
    range: { start: "2026-11-27", end: "2026-11-29" },
    location: { name: "Andheri West, Mumbai, Maharashtra 400053", lat: 19.1364, lng: 72.8296 },
    address: "Flat 402, Sea Breeze CHS, Lokhandwala Complex, Andheri West, Mumbai 400053",
    contact: "email",
  }),
};
