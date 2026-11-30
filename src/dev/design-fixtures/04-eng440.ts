import type { BackendProduct } from "@/lib/types";
import { fixtures as pdp } from "./04-pdp";
import type { DevFixture } from "./registry";

// ENG-440 K24 (Figma pass 2): pdp · closed now (book for the morning) · Verified owner (2188:31989) is 2089:22295 with the
// ENG-449 owner badge, scrolled to its About the owner: the frame's content sits at −2126 under the 54 status bar.
// Spread into 04.ts.
const closedNow = pdp["2089:22295"];
const PRODUCT = Object.keys(closedNow.responses).find((key) => key.startsWith("GET /api/products/"))!;
const product = closedNow.responses[PRODUCT] as BackendProduct;

export const fixtures: Record<string, DevFixture> = {
  "2188:31989": {
    ...closedNow,
    params: { ...(closedNow.params as object), design: { scrollY: 2180 } },
    responses: { ...closedNow.responses, [PRODUCT]: { ...product, owner: { ...product.owner!, owner_verified: true } } },
  },
};
