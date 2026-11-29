import { fixtures as booking } from "./05-booking";
import { fixtures as eng440 } from "./05-eng440";
import { fixtures as kyc } from "./05-kyc";
import { fixtures as review } from "./05-review";
import type { DevFixture } from "./registry";

/**
 * Design fixtures for Figma section 05, keyed by frame id (registry.ts). Each build group owns a sub-file; this file
 * only aggregates them.
 */
export const fixtures: Record<string, DevFixture> = { ...review, ...kyc, ...booking, ...eng440 };
