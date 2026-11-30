import { fixtures as booking } from "./06-booking";
import { fixtures as courier } from "./06-courier";
import { fixtures as dayof } from "./06-dayof";
import { fixtures as rentals } from "./06-rentals";
import type { DevFixture } from "./registry";

/**
 * Design fixtures for Figma section 06, keyed by frame id (registry.ts). Each build group owns a sub-file (ENG-431:
 * G1 rentals and booking, G2 dayof, G3 courier); this file only aggregates them.
 */
export const fixtures: Record<string, DevFixture> = { ...rentals, ...booking, ...dayof, ...courier };
