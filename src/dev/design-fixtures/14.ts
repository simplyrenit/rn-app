import type { Notification, NotificationUser } from "@/backend/useNotification";
import type { DevFixture } from "./registry";
import { riya } from "./14-common";
import { fixtures as request } from "./14-request";
import { fixtures as support } from "./14-support";

// Every fixture here has a session (plan safety rule 1): each axiosInstance read is served or 404s and each unlisted
// write gets a 409, so nothing reaches QA. Notifications' mark-all-read PATCHes are never listed, so opening the
// screen marks nothing read on QA (rule 4).

const sender: NotificationUser = { username: "riya_sharma", image: null, first_name: "Riya", last_name: "Sharma" };

// `created_at` is computed at bundle load (reload right before diffing, plan rule 7). 1h35m and 2h35m round to "2 hours
// ago" and "3 hours ago" for about 55 minutes. moment never prints weeks, so the last row reads "7 days ago" where the
// frame says "a week ago" (recorded as fail-heatmap).
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

const row = (id: number, message: string, age: number, is_read: boolean): Notification => ({
  id: `design-${id}`,
  user: sender,
  actor: sender,
  message,
  is_read,
  created_at: ago(age),
});

// 2097:31454's rows, in frame order; the first two are unread (the two brand dots).
const NOTIFICATIONS: Notification[] = [
  row(1, "Your arrival window is Sat 22 Nov, 10:00 – 11:00 am.", HOUR + 35 * 60 * 1000, false),
  row(2, "Bluetooth speaker: your handover code is ready. Arrival Sat 22 Nov, 10:00 am.", 2 * HOUR + 35 * 60 * 1000, false),
  row(3, "Bluetooth speaker is with you. Return it by the end of the last day.", DAY, true),
  row(4, "Rohan Mehta left a review on your product.", 2 * DAY, true),
  row(5, "₹3,000 sent to your bank account ending 4821", 5 * DAY, true),
  row(6, "Verify your bank account to receive ₹1,830", 7 * DAY, true),
];

const session = { user: riya };

/** Design fixtures for Figma section 14, keyed by frame id (registry.ts). */
export const fixtures: Record<string, DevFixture> = {
  ...support,
  ...request,
  "2097:31454": { route: "notification", responses: { "GET /notification/": { results: NOTIFICATIONS } }, session },
  "2097:31514": { route: "notification", responses: { "GET /notification/": { results: [] } }, session },
  "2097:31549": { route: "faq", params: { design: { open: 0 } }, responses: {}, session },
  "2097:31631": { route: "contactUs", responses: {}, session },
  "2097:31688": { route: "whoWeAre", responses: {}, session },
  // 2097:32040 (error boundary) has no fixture: nothing a response can do makes a screen throw, and the fallback
  // unmounts Navigation. Checked by jest, components/__tests__/error-boundary.test.tsx.
};
