import type { DrivingLicence } from "@/lib/types";
import { STATUS, kyc, session } from "./05-kyc";
import { quote, review } from "./05-review";
import type { DevFixture } from "./registry";

// ENG-440 K22: ENG-448's driving licence has no 2.1 frame. These `nf:` fixtures (link: renit-qa://dev/fixture/nf-<name>)
// draw it for a side-by-side look against the closest 05 frames: the form against kyc-details 2089:30754, the results
// against kyc-status 2089:31007 / 31055, the price screen's card against 2089:27180's ID check card. Reads only: the
// licence submit is never tapped, and would get the interceptor's 409. Spread into 05.ts.

const YEAR_MS = 365 * 86_400_000;
// An ID check in force, counted from the device clock so it never lapses under the fixture.
const idVerified = (driving_licence: DrivingLicence | null) =>
  kyc({
    kyc_status: "verified",
    case_ref: "kyc_design_dl",
    verified_at: new Date(Date.now() - YEAR_MS / 2).toISOString(),
    valid_until: new Date(Date.now() + YEAR_MS / 2).toISOString(),
    valid_months: 12,
    can_reverify: false,
    driving_licence,
  });

const licence = (driving_licence: DrivingLicence | null): DevFixture => ({
  route: "KycDrivingLicence",
  params: { source: "booking" },
  responses: { [STATUS]: idVerified(driving_licence) },
  session,
});

const rabDl = review({}, quote({ can_book: false, blockers: ["driving_licence_needed"] }));

export const fixtures: Record<string, DevFixture> = {
  "nf:dl-form": licence(null),
  "nf:dl-verified": licence({
    state: "approved",
    classes: ["LMV"],
    valid_until: new Date(Date.now() + 10 * YEAR_MS).toISOString(),
  }),
  "nf:dl-rejected": licence({ state: "rejected", classes: [], valid_until: null }),
  // ENG-470: a licence check in its last 30 days (Check again over Done), and a re-check refused while it still counts.
  "nf:dl-renew": licence({ state: "approved", classes: ["LMV"], valid_until: new Date(Date.now() + 20 * 86_400_000).toISOString() }),
  "nf:dl-recheck-rejected": licence({ state: "rejected", classes: ["LMV"], valid_until: new Date(Date.now() + 20 * 86_400_000).toISOString() }),
  // The price screen with Book now refused for the licence: the ID check is in force, so the licence card shows.
  "nf:rab-dl": { ...rabDl, responses: { ...rabDl.responses, [STATUS]: idVerified(null) } },
};
