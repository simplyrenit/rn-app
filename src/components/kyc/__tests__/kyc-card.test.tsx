import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { TouchableOpacity, View } from "react-native";
// No type package for it is installed (it comes with jest-expo); the tests only need create and act.
// @ts-ignore
import TestRenderer, { act } from "react-test-renderer";

// kyc-card · states (2095:26508, 15 states): the board is checked here, one render per state, with the real copy
// (lib/kyc.ts). The card reads the clock for expiry, so it is pinned to 28 Nov 2026 midday IST.
let mockAccountType = "merchant";
let mockData: any = null;
let mockErrorAt = 0;
const mockNavigate = jest.fn();

jest.mock("@/context/global-context", () => ({
  useGlobalContext: () => ({ userDetails: { username: "lens_house", account_type: mockAccountType } }),
}));
jest.mock("@/backend/kyc", () => ({
  useKycStatus: () => ({ data: mockData, errorUpdatedAt: mockErrorAt }),
  useKycBadgeSync: () => undefined,
}));
jest.mock("@/lib/types", () => ({ useTypedNavigation: () => ({ navigate: mockNavigate }) }));
jest.mock("@/lib/theme", () => {
  const { lightColors } = require("@/lib/design-tokens");
  return { useTheme: () => ({ color: lightColors, isDark: false }) };
});
jest.mock("../kyc-chip", () => ({ KycChip: (_: any) => null }));
jest.mock("react-native-heroicons/outline", () => ({ CheckCircleIcon: (_: any) => null }));
// Kit components as prop-keeping stand-ins, so the test reads the props the card passes.
jest.mock("@/components/core", () => {
  const { Text: T } = require("react-native");
  return {
    Text: ({ children, ...props }: any) => <T {...props}>{children}</T>,
    Button: (_: any) => null,
    Skeleton: (_: any) => null,
  };
});

// eslint-disable-next-line import/first
import { KycCard } from "../kyc-card";

const core = require("@/components/core");
const { KycChip } = require("../kyc-chip");
const { CheckCircleIcon } = require("react-native-heroicons/outline");

const status = (over: any) => ({
  kyc_status: "none",
  case_ref: "kyc_01",
  business_verified: false,
  business_verified_at: null,
  reason_code: null,
  next_action: null,
  updated_at: null,
  ...over,
});

const render = () => {
  let renderer: any;
  act(() => {
    renderer = TestRenderer.create(<KycCard isDark={false} />);
  });
  // The card's own texts: the "KYC" heading sits outside it (26508 draws the card alone).
  const card = renderer.root.findByType(TouchableOpacity);
  const texts = card.findAllByType(core.Text).map((t: any) => String(t.props.children));
  const buttons = renderer.root.findAllByType(core.Button);
  const chip = renderer.root.findByType(KycChip).props;
  const ticks = renderer.root.findAllByType(CheckCircleIcon).map((i: any) => i.props);
  return { renderer, card, texts, buttons, chip, ticks };
};

// Dates for the clock-dependent rows (now = 28 Nov 2026 12:00 IST).
const DATES = "Verified on 12 Oct 2026 · Valid until 12 Oct 2027";
const verifiedWithDates = {
  kyc_status: "verified",
  verified_at: "2026-10-12T12:00:00+05:30",
  valid_until: "2027-10-12T12:00:00+05:30",
  valid_months: 12,
  can_reverify: false,
};
const PERSON_TICKS = ["PAN", "Aadhaar, through DigiLocker"];
const WARNING = "Expires in 12 days. Re-verify now; your current check stays valid until the new one is decided.";

// [board label, account, status, card texts (title, body, then dates, ticks, warning), CTA or null, chip icon, chip tone]
const STATES: [string, string, any, string[], string | null, string, string][] = [
  ["Merchant · none", "merchant", { case_ref: null }, ["Get a Verified business badge", "Show renters your business is real. It takes a few minutes."], "Verify my business", "shield", "brand"],
  ["Pending", "merchant", { kyc_status: "pending" }, ["Checking your details", "This usually takes a minute."], null, "clock", "info"],
  ["Action required", "merchant", { kyc_status: "action_required" }, ["Finish verifying with DigiLocker", "One more step: confirm your Aadhaar with DigiLocker."], "Continue verification", "identification", "warning"],
  ["In review", "merchant", { kyc_status: "in_review" }, ["Under review", "Our team is reviewing your details. We'll notify you."], null, "clock", "info"],
  ["Verified", "merchant", { kyc_status: "verified", business_verified: true }, ["Verified business", "Your badge shows on your profile and listings."], null, "shield-solid", "brand"],
  ["Rejected", "merchant", { kyc_status: "rejected", reason_code: "gstin_name_mismatch" }, ["We couldn't verify your business", "The name on your GSTIN didn't match the name on your PAN."], "Try again", "exclamation", "warning"],
  ["Timed out", "merchant", { reason_code: "case_expired" }, ["Your verification timed out", "The DigiLocker step wasn't finished in time, so we closed it. Start again whenever you're ready."], "Start again", "exclamation", "warning"],
  ["Badge removed", "merchant", { reason_code: "gstin_inactive" }, ["Your Verified badge was removed", "The GST records no longer show your GSTIN as active, so we've taken the badge off your shop."], "Verify again", "exclamation", "warning"],
  ["Person · none", "user", {}, ["KYC not done yet", "Verify once. It stays valid for 12 months."], "Start ID check", "shield", "brand"],
  ["Person · verified", "user", { kyc_status: "verified", business_verified: true }, ["KYC verified", "You can book on Renit."], null, "shield-solid", "brand"],
  ["Person · rejected", "user", { kyc_status: "rejected", reason_code: "pan_invalid" }, ["We couldn't verify your ID", "We couldn't verify the PAN you entered."], "Try again", "exclamation", "warning"],
  // ENG-446 (2171:31704 / 31721 / 31746 / 31763).
  ["Person · verified, with dates and checks", "user", verifiedWithDates, ["KYC verified", "You can book on Renit.", DATES, ...PERSON_TICKS], null, "shield-solid", "brand"],
  ["Person · verified, expiring soon", "user", { ...verifiedWithDates, verified_at: "2025-12-10T12:00:00+05:30", valid_until: "2026-12-10T12:00:00+05:30", can_reverify: true }, ["KYC verified", "You can book on Renit.", "Verified on 10 Dec 2025 · Valid until 10 Dec 2026", ...PERSON_TICKS, WARNING], "Re-verify", "exclamation", "warning"],
  ["Person · expired", "user", { reason_code: "kyc_expired", valid_until: null, valid_months: 12 }, ["Your KYC has expired", "Your ID check was valid for 12 months and has now expired."], "Re-verify", "exclamation", "warning"],
  // ENG-447: a reviewer withdrew an approved check (no case open, a reviewer's reason).
  ["Person · withdrawn", "user", { reason_code: "duplicate_identity" }, ["Your KYC was withdrawn", "After a review, your ID check no longer counts."], "Verify again", "exclamation", "warning"],
  ["Merchant · withdrawn", "merchant", { reason_code: "pan_invalid" }, ["Your verification was withdrawn", "After a review, your verification no longer counts."], "Verify again", "exclamation", "warning"],
  ["Merchant · expired", "merchant", { reason_code: "kyc_expired", valid_until: null, valid_months: 12 }, ["Your verification has expired", "Your Verified business badge is off until you verify again."], "Verify again", "exclamation", "warning"],
];

describe("KycCard (2095:26508)", () => {
  beforeAll(() => {
    jest.useFakeTimers().setSystemTime(new Date("2026-11-28T12:00:00+05:30"));
  });
  afterAll(() => {
    jest.useRealTimers();
  });
  beforeEach(() => {
    mockNavigate.mockClear();
    mockErrorAt = 0;
  });

  it("draws the board's 15 states plus ENG-447's two withdrawn states (not drawn on the board)", () => {
    expect(STATES).toHaveLength(17);
  });

  it.each(STATES)("%s", (_label, account, over, texts, cta, icon, tone) => {
    mockAccountType = account;
    mockData = status(over);
    const { texts: drawn, buttons, chip, card, ticks } = render();
    expect(drawn).toEqual(texts);
    // A 40 chip with a 20 icon; the warning chip while it is expiring.
    expect(chip).toMatchObject({ icon, tone, iconSize: 20 });
    if (cta === null) {
      expect(buttons).toHaveLength(0);
    } else {
      expect(buttons).toHaveLength(1);
      // Secondary tonal 44, not the old compact primary.
      expect(buttons[0].props).toMatchObject({ variant: "outline", tone: "tonal", size: "compact", children: cta });
    }
    // One outline check-circle 16 at 70% per tick, never a "✓" glyph.
    const tickTexts = texts.filter((t) => PERSON_TICKS.includes(t));
    expect(ticks).toHaveLength(tickTexts.length);
    ticks.forEach((t: any) => expect(t).toMatchObject({ size: 16, color: "rgba(0,0,0,0.70)" }));
    expect(drawn.join(" ")).not.toContain("✓");
    // The dates at 60%, the ticks at 70%, the warning in the warning tone.
    const toneOf = (text: string) => card.findAllByType(core.Text).find((t: any) => String(t.props.children) === text).props.tone;
    if (texts.includes(DATES)) expect(toneOf(DATES)).toBe("dim");
    tickTexts.forEach((t) => expect(toneOf(t)).toBe("body"));
    if (texts.includes(WARNING)) expect(toneOf(WARNING)).toBe("warning");
    // The card: r12, 1pt line border, padding 16, gap 12.
    expect(Object.assign({}, ...[card.props.style].flat(2).filter(Boolean))).toMatchObject({
      borderRadius: 12,
      borderWidth: 1,
      borderColor: "#E6E6E6",
      padding: 16,
      gap: 12,
    });
  });

  // 2171:31843 / 2171:32014: the "KYC" heading, a group header 8 above the card, outside the card's label.
  it("heads the card with KYC, outside the card", () => {
    mockAccountType = "user";
    mockData = status({ case_ref: null });
    const { renderer, card } = render();
    const heading = renderer.root.findAllByType(core.Text).filter((t: any) => t.props.children === "KYC");
    expect(heading).toHaveLength(1);
    expect(heading[0].props).toMatchObject({ accessibilityRole: "header", role: "groupHeader" });
    expect(card.findAll((n: any) => n === heading[0])).toHaveLength(0);
    expect(card.props.accessibilityLabel.split(". ")[0]).toBe("KYC not done yet");
    const section = renderer.root.findAllByType(View)[0].props.style;
    expect(Object.assign({}, ...[section].flat(2).filter(Boolean))).toMatchObject({ gap: 8 });
  });

  it("places the section with the caller's style", () => {
    mockAccountType = "user";
    mockData = status({ case_ref: null });
    let renderer: any;
    act(() => {
      renderer = TestRenderer.create(<KycCard isDark={false} style={{ marginHorizontal: 24, paddingTop: 4 }} />);
    });
    const section = renderer.root.findAllByType(View)[0].props.style;
    expect(Object.assign({}, ...[section].flat(2).filter(Boolean))).toMatchObject({ gap: 8, marginHorizontal: 24, paddingTop: 4 });
  });

  it("shows the heading over the skeleton while loading", () => {
    mockData = undefined;
    let renderer: any;
    act(() => {
      renderer = TestRenderer.create(<KycCard isDark={false} />);
    });
    expect(renderer.root.findAllByType(core.Skeleton)).toHaveLength(1);
    expect(renderer.root.findAllByType(core.Text).map((t: any) => t.props.children)).toEqual(["KYC"]);
  });

  it("draws nothing, heading included, when the status cannot be read", () => {
    mockData = undefined;
    mockErrorAt = 1;
    let renderer: any;
    act(() => {
      renderer = TestRenderer.create(<KycCard isDark={false} />);
    });
    expect(renderer.toJSON()).toBeNull();
  });

  // ENG-446: the KYC section is shown for every account, a person with nothing on file included.
  it("shows for a person with nothing on file", () => {
    mockAccountType = "user";
    mockData = status({ case_ref: null });
    const { texts } = render();
    expect(texts).toEqual(["KYC not done yet", "Verify once. It stays valid for 12 months."]);
  });
});
