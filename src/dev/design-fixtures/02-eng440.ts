import type { DevFixture } from "./registry";

// ENG-440 K23: the 02b error states. Seeds only: every send handler returns early under a seed (plan §1), and on these
// fixtures Start again, Continue and the Google/Apple buttons are never tapped (plan §7). Spread into 02.ts.
const phone = "+919812345678";

export const fixtures: Record<string, DevFixture> = {
  // verify · wrong code: the frame's digits, marked wrong.
  "2190:32112": {
    route: "Verify",
    params: { phone, verificationType: "phone", design: { code: "482193", wrong: true, resendIn: 24 } },
    responses: {},
  },
  // sign-in · invalid number: the frame's +1 (US) number (ENG-440-B `design.country`).
  "2190:32196": {
    route: "Welcome",
    params: { design: { phone: "555 01", error: "Enter a valid mobile number.", country: "US" } },
    responses: {},
  },
  // your-name · code ran out / account exists: the real path's words and Start again (your-name.tsx MESSAGES).
  "2190:32152": { route: "YourName", params: { design: { firstName: "Asha", lastName: "Kapoor", error: "expired" } }, responses: {} },
  "2190:32174": { route: "YourName", params: { design: { firstName: "Asha", lastName: "Kapoor", error: "exists" } }, responses: {} },
};
