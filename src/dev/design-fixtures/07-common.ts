// ENG-432: what the three section-07 sub-files share (plan, Step 0), re-exported read-only from 06-common. Additive
// only: G1 (07-return.ts) and G2 (07-fault.ts) import these. Each fixture sets its own `server_time` (plan, Clocks).
export { HELP, asha, booking, photo, session } from "./06-common";
