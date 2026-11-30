import { fixtures as capture } from "./07-capture";
import { fixtures as claims } from "./07-claims";
import { fixtures as eng440 } from "./07-eng440";
import { fixtures as fault } from "./07-fault";
import { fixtures as monthly } from "./07-monthly";
import { fixtures as ret } from "./07-return";
import type { DevFixture } from "./registry";

/**
 * Design fixtures for Figma section 07, keyed by frame id (registry.ts). Each build group owns a sub-file (ENG-432:
 * G1 07-return, G2 07-fault, G3 07-monthly; pass 2: G4 07-claims, G5 07-capture); this file only aggregates them (the 06.ts pattern).
 */
export const fixtures: Record<string, DevFixture> = { ...capture, ...claims, ...fault, ...monthly, ...ret, ...eng440 };
