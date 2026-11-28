import type { DevFixture } from "./registry";
import { riya, unlocked } from "./14-common";

// Report a problem, Feedback and the toasts (ENG-439 G2). Every fixture has a session (plan safety rule 1), so
// `POST /platform-feedback/` is refused with a 409 unless a fixture lists it: no real report or feedback reaches QA.
// Only 2097:32179 lists it, as a 200, to draw the success toast. The seeds do not guard the submit (rule 3).

const session = { user: riya };

const REPORT_TEXT =
  "The map on the search screen zooms out to the whole of India every time I come back from a product, so I have to find my area again.";
const FEEDBACK_TEXT =
  "Love the live booking. It would help to see the shop’s opening hours on the product page before I pick dates.";

const reportFilled: DevFixture = {
  route: "ReportAProblem",
  params: { design: { text: REPORT_TEXT, focused: true } },
  responses: {},
  session,
};

export const fixtures: Record<string, DevFixture> = {
  // report-a-problem · empty (Report disabled).
  "2097:31776": { route: "ReportAProblem", responses: {}, session },
  // report-a-problem · filled: the focused edge comes from the seed, with no keyboard.
  "2097:31820": reportFilled,
  // toast · error: tap Report, the POST is refused (409) and the screen's own toast.error fires above the bar.
  "2097:31861": reportFilled,
  // feedback · empty (Submit disabled).
  "2097:31908": { route: "feedback", responses: {}, session },
  // feedback · filled.
  "2097:31952": {
    route: "feedback",
    params: { design: { text: FEEDBACK_TEXT, focused: true } },
    responses: {},
    session,
  },
  // toast · success, simple: open 2095-25572 (Profile) first, then this; tap Report, the POST is served,
  // toast.success fires and goBack lands on Profile. The only POST listed in this story.
  "2097:32179": {
    ...reportFilled,
    responses: { "GET /access/unlock/": unlocked, "POST /platform-feedback/": {} },
  },
};
