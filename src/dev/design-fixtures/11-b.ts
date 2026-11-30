import { Image } from "react-native";
import { session } from "./11-common";
import type { DevFixture } from "./registry";

/**
 * Section 11 group B (ENG-436): edit unavailability and edit images. Every fixture has a design session, so the
 * screens' reads stay local and every write (Update, Update product) is refused with a 409.
 */

// The photos are cut from the frames' own 3x PNGs (src/dev/assets/11): each tile is a different crop of one PS5
// shot, which an image-fill export would not carry. The grid tiles had the frame's 50% remove disc divided back out
// (the app draws its own); the cover crop is the 182×198 portrait 2095:24328 draws contained in the crop box.
const uri = (asset: number) => Image.resolveAssetSource(asset)?.uri ?? "";
const GRID_IMAGES = [
  uri(require("../assets/11/ps5-grid-1.jpg")),
  uri(require("../assets/11/ps5-grid-2.jpg")),
  uri(require("../assets/11/ps5-grid-3.jpg")),
];
const COVER_TILES = [
  uri(require("../assets/11/ps5-cover-tile-1.jpg")),
  uri(require("../assets/11/ps5-cover-tile-2.jpg")),
  uri(require("../assets/11/ps5-cover-tile-3.jpg")),
];
const COVER_CROP = uri(require("../assets/11/ps5-cover-crop.jpg"));

const name = "ps5-with-fifa-24";

export const fixtures: Record<string, DevFixture> = {
  // edit-availability · no dates yet, range picked: the frame's clock (22 Nov 2026) and 27–28 picked, not added.
  "2095:23328": {
    route: "EditProductAvailability",
    params: {
      name,
      dates_blocked: [],
      design: { today: "2026-11-22", selected: { startDate: "2026-11-27", endDate: "2026-11-28" } },
    },
    responses: {},
    session,
  },
  // edit-availability · dates blocked.
  "2095:23467": {
    route: "EditProductAvailability",
    params: {
      name,
      dates_blocked: [
        { start_date: "2026-11-24", end_date: "2026-11-26" },
        { start_date: "2026-11-29", end_date: "2026-11-30" },
      ],
      design: { today: "2026-11-22" },
    },
    responses: {},
    session,
  },
  // edit-images · photos.
  "2095:24163": {
    route: "EditProductImages",
    params: { images: GRID_IMAGES, name, coverImage: GRID_IMAGES[0] },
    responses: {},
    session,
  },
  // edit-images · add photo sheet (opened by the seed; never tap its tiles: they open the native pickers).
  "2095:24211": {
    route: "EditProductImages",
    params: { images: GRID_IMAGES, name, coverImage: GRID_IMAGES[0], design: { sheet: "add-photo" } },
    responses: {},
    session,
  },
  // edit-images · cover, none selected: the cover is not one of the images, so nothing is picked.
  "2095:24280": {
    route: "EditCoverImage",
    params: { images: COVER_TILES, name, coverImage: "design-cover-not-in-images" },
    responses: {},
    session,
  },
  // edit-images · cover set, scrolled 38 (the frame's Body starts at y72, not 110).
  "2095:24328": {
    route: "EditCoverImage",
    params: {
      images: [COVER_CROP, COVER_TILES[1], COVER_TILES[2]],
      name,
      coverImage: COVER_CROP,
      design: { scrollY: 38 },
    },
    responses: {},
    session,
  },
};
