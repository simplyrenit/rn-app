import { describe, expect, it } from "@jest/globals";
import {
  DL_PATTERN,
  cleanDl,
  dlCardCopy,
  dlClasses,
  dlCovers,
  dlFieldErrors,
  dlRenewable,
  dlResult,
  dlRow,
  dobInput,
  dobIso,
} from "@/lib/driving-licence";
import type { DrivingLicence } from "@/lib/types";

// Synthetic numbers only: no state's code is ZZ, and the serial is the 0000 block the fake provider reads.
const DL = "ZZ9920200000000";
const NOW = new Date("2026-11-29T10:00:00+05:30");

const dl = (over: Partial<DrivingLicence> = {}): DrivingLicence => ({
  state: "approved",
  classes: ["LMV", "MCWG"],
  valid_until: "2031-11-29T00:00:00+05:30",
  ...over,
});

describe("the DL number", () => {
  it("keeps it as the API takes it: upper case, without the spaces, hyphens and slashes licences print", () => {
    expect(cleanDl("zz99 2020-0000000")).toBe(DL);
    expect(cleanDl("zz-99/2020 0000000")).toBe(DL);
    expect(cleanDl("ZZ99202000000001234567")).toHaveLength(18); // the longest rn-kyc takes
  });

  it("takes the plausible shapes and refuses an obvious typo", () => {
    expect(DL_PATTERN.test(DL)).toBe(true);
    expect(DL_PATTERN.test("ZZ990000000000")).toBe(true); // 14: an older card
    expect(DL_PATTERN.test("ZZ99")).toBe(false);
    expect(DL_PATTERN.test("9Z9920200000000")).toBe(false); // the state's letters first
    expect(DL_PATTERN.test("ZZA9ZZZZ")).toBe(false); // the serial is digits
    expect(DL_PATTERN.test("ZZA920200000000")).toBe(true); // an RTO code with a letter, as rn-kyc allows
    expect(DL_PATTERN.test("")).toBe(false);
  });
});

describe("the date of birth", () => {
  it("puts the slashes in as it is typed", () => {
    expect(dobInput("1")).toBe("1");
    expect(dobInput("150")).toBe("15/0");
    expect(dobInput("15012000")).toBe("15/01/2000");
    expect(dobInput("15/01/2000")).toBe("15/01/2000");
    expect(dobInput("15/01/20001")).toBe("15/01/2000");
    expect(dobInput("15/")).toBe("15");
  });

  it("sends the day typed, never the day before (a local midnight in India is the day before in UTC)", () => {
    expect(dobIso("15/01/2000", NOW)).toBe("2000-01-15");
    expect(dobIso("01/01/1990", NOW)).toBe("1990-01-01");
  });

  it("refuses a day that does not exist, a half-typed one, or someone under 16", () => {
    expect(dobIso("31/02/2000", NOW)).toBeNull();
    expect(dobIso("00/01/2000", NOW)).toBeNull();
    expect(dobIso("15/13/2000", NOW)).toBeNull();
    expect(dobIso("15/01/20", NOW)).toBeNull();
    expect(dobIso("29/11/2010", NOW)).toBe("2010-11-29"); // 16 today
    expect(dobIso("30/11/2010", NOW)).toBeNull();
    expect(dobIso("15/01/2030", NOW)).toBeNull();
    expect(dobIso("15/01/1890", NOW)).toBeNull();
  });
});

describe("the classes", () => {
  it("counts only a check in force", () => {
    expect(dlClasses(dl(), NOW)).toEqual(["LMV", "MCWG"]);
    expect(dlClasses(dl({ valid_until: "2026-11-28T00:00:00+05:30" }), NOW)).toEqual([]);
    expect(dlClasses(dl({ state: "revoked", classes: [], valid_until: null }), NOW)).toEqual([]);
    expect(dlClasses(null, NOW)).toEqual([]);
    expect(dlClasses(undefined, NOW)).toEqual([]);
  });

  it("takes any one of a category's classes", () => {
    expect(dlCovers(["MCWG"], ["MCWOG", "MCWG"])).toBe(true);
    expect(dlCovers(["LMV"], ["MCWG"])).toBe(false);
    expect(dlCovers([], ["LMV"])).toBe(false);
  });
});

describe("a refused submit", () => {
  it("names the fields the server named", () => {
    expect(dlFieldErrors({ fields: { "inputs.dl_number": "bad" } })).toEqual({ dl: true, dob: false, consent: false, other: false });
    expect(dlFieldErrors({ fields: { dob: "bad", consent_version: "old" } })).toMatchObject({ dob: true, consent: true });
    expect(dlFieldErrors({ fields: { name: "?" } }).other).toBe(true);
    expect(dlFieldErrors(null).other).toBe(true);
  });
});

describe("the screen's result", () => {
  it("shows the classes and the date for an approval, being reviewed, or couldn't verify", () => {
    expect(dlResult(dl(), NOW)).toEqual({ ok: true, title: "Driving licence verified", body: "LMV, MCWG · valid until 29 Nov 2031" });
    expect(dlResult(dl({ state: "awaiting_review", classes: [], valid_until: null }), NOW)).toMatchObject({
      ok: true,
      title: "Your driving licence is being reviewed",
    });
    const rejected = dlResult(dl({ state: "rejected", classes: [], valid_until: null }), NOW);
    expect(rejected).toMatchObject({ ok: false, title: "We couldn't verify your driving licence" });
    expect(rejected.body).toMatch(/number and date of birth/);
  });
});

describe("the Profile row", () => {
  it("shows the licence in force, where it stands, or the way to add one", () => {
    expect(dlRow(dl({ classes: ["LMV"] }), NOW)).toEqual({ text: "✓ LMV · valid until 29 Nov 2031", action: null });
    expect(dlRow(dl({ state: "awaiting_review", classes: [], valid_until: null }), NOW)).toEqual({ text: "Being reviewed", action: null });
    expect(dlRow(dl({ state: "rejected", classes: [], valid_until: null }), NOW)?.action).toBe("Try again");
    expect(dlRow(null, NOW)).toEqual({ text: null, action: "Add driving licence" });
    // Run out, or revoked: added again.
    expect(dlRow(dl({ valid_until: "2026-11-01T00:00:00+05:30" }), NOW)).toEqual({ text: null, action: "Add driving licence" });
    expect(dlRow(dl({ state: "revoked", classes: [], valid_until: null }), NOW)?.action).toBe("Add driving licence");
  });

  it("offers Check again in the last 30 days of a licence in force (ENG-470), and nowhere else", () => {
    const in30 = dl({ classes: ["LMV"], valid_until: "2026-12-29T10:00:00+05:30" });
    const in31 = dl({ classes: ["LMV"], valid_until: "2026-12-30T10:00:00+05:30" });
    expect(dlRenewable(in30, NOW)).toBe(true);
    expect(dlRenewable(in31, NOW)).toBe(false);
    expect(dlRenewable(dl({ valid_until: "2026-11-01T00:00:00+05:30" }), NOW)).toBe(false); // run out: Add instead
    expect(dlRow(in30, NOW)).toEqual({ text: "✓ LMV · valid until 29 Dec 2026", action: "Check again" });
    expect(dlRow(in31, NOW)?.action).toBeNull();
    // The screen: still verified, with Check again first.
    expect(dlResult(in30, NOW)).toMatchObject({ ok: true, renew: true, title: "Driving licence verified" });
    expect(dlResult(in30, NOW).body).toMatch(/^LMV · valid until 29 Dec 2026\. Check it again/);
    expect(dlResult(in31, NOW)).not.toHaveProperty("renew");
    // A re-check waiting for a reviewer: no second check, and the screen says it is being reviewed.
    const reviewing = { ...in30, state: "awaiting_review" as const };
    expect(dlRenewable(reviewing, NOW)).toBe(false);
    expect(dlRow(reviewing, NOW)).toEqual({ text: "✓ LMV · valid until 29 Dec 2026", action: null });
    expect(dlResult(reviewing, NOW)).toMatchObject({ ok: true, title: "Your driving licence is being reviewed" });
    // A re-check refused while the old licence still counts: not "verified", and Try again.
    const refused = { ...in30, state: "rejected" as const };
    expect(dlResult(refused, NOW)).toMatchObject({ ok: false, title: "We couldn't verify your driving licence" });
    expect(dlResult(refused, NOW).body).toMatch(/stays valid until 29 Dec 2026\.$/);
    expect(dlRow(refused, NOW)).toEqual({
      text: "✓ LMV · valid until 29 Dec 2026. We couldn't verify the new check.",
      action: "Try again",
    });
  });

  it("is absent with an older API, which sends no driving_licence at all", () => {
    expect(dlRow(undefined, NOW)).toBeNull();
  });
});

describe("the price screen's card", () => {
  it("asks for the licence, with the button that opens its screen", () => {
    expect(dlCardCopy(null, null, false, NOW)).toEqual({
      title: "Verify your driving licence to book this vehicle",
      body: "Your licence number and date of birth. It takes a minute.",
      action: "Verify driving licence",
    });
    expect(dlCardCopy(dl({ state: "rejected", classes: [], valid_until: null }), null, false, NOW).action).toBe("Try again");
  });

  it("offers no button while it is reviewed, or for a licence of the wrong class", () => {
    expect(dlCardCopy(dl({ state: "awaiting_review", classes: [], valid_until: null }), null, false, NOW)).toMatchObject({
      title: "Your driving licence is being reviewed",
      action: null,
    });
    expect(dlCardCopy(dl({ classes: ["MCWOG"] }), ["LMV"], false, NOW)).toEqual({
      title: "Your driving licence doesn't cover this vehicle",
      body: "Your verified licence isn't for this kind of vehicle.",
      action: null,
    });
  });

  it("does not call a licence just approved the wrong one while the quote is read again", () => {
    expect(dlCardCopy(dl(), null, true, NOW).body).toBe("Checking this vehicle again…");
    expect(dlCardCopy(dl(), ["LMV"], false, NOW).body).toBe("Checking this vehicle again…");
  });

  it("writes no digit or rupee figure, like the ID check's card", () => {
    const all = [
      dlCardCopy(null, null, false, NOW),
      dlCardCopy(dl({ state: "awaiting_review", classes: [], valid_until: null }), null, false, NOW),
      dlCardCopy(dl({ state: "rejected", classes: [], valid_until: null }), null, false, NOW),
      dlCardCopy(dl(), null, true, NOW),
      dlCardCopy(dl({ classes: ["MCWOG"] }), ["LMV"], false, NOW),
    ];
    for (const copy of all) expect(`${copy.title} ${copy.body} ${copy.action ?? ""}`).not.toMatch(/₹|\d/);
  });
});
