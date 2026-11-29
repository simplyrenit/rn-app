import type { PublicOwner } from "@/lib/types";
import { fixtures as searchOwner } from "./03-search-owner";
import type { DevFixture } from "./registry";

// ENG-440 K24 (Figma pass 2): owner-profile · New host · Verified owner (2188:32210) is 2089:36523's Aarav Shah with the
// ENG-449 owner badge. Spread into 03.ts.
const newHost = searchOwner["2089:36523"];
const OWNER = "GET /owner-details/";

export const fixtures: Record<string, DevFixture> = {
  "2188:32210": {
    ...newHost,
    responses: { ...newHost.responses, [OWNER]: { ...(newHost.responses[OWNER] as PublicOwner), owner_verified: true } },
  },
};
