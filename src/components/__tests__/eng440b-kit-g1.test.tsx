import { describe, expect, it, jest } from "@jest/globals";
import fs from "fs";
import path from "path";
import React from "react";
import { StyleSheet, Text as RNText, View } from "react-native";
// No type package for it is installed (it comes with jest-expo); the tests only need create and act.
// @ts-ignore
import TestRenderer, { act } from "react-test-renderer";

// ENG-440-B G1: Chip count, the warning Button's SemiBold label, the bar's disabledTone link, the one OutlineLabel, and
// the Stepper / CheckBox fills that go clear in dark only.

let mockDark = false;
jest.mock("@/lib/theme", () => {
  const { lightColors, darkColors } = require("@/lib/design-tokens");
  return { useTheme: () => ({ color: mockDark ? darkColors : lightColors, isDark: mockDark }) };
});
jest.mock("@/lib/haptics", () => ({ tapFeedback: () => {} }));
jest.mock("../core/use-press-feedback", () => ({
  usePressFeedback: () => ({ onPressIn: () => {}, onPressOut: () => {}, pressStyle: null }),
}));
jest.mock("@/lib/use-keyboard-inset", () => ({ useKeyboardInset: () => 0 }));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));

// eslint-disable-next-line import/first
import { lightColors, darkColors } from "@/lib/design-tokens";
// eslint-disable-next-line import/first
import { BottomBar, OutlineLabel } from "../core/bottom-bar";
// eslint-disable-next-line import/first
import { Button, resolveButtonStyle } from "../core/button";
// eslint-disable-next-line import/first
import { CheckBox } from "../core/checkbox";
// eslint-disable-next-line import/first
import { Chip } from "../core/chip";
// eslint-disable-next-line import/first
import { SheetFooter } from "../core/sheet-footer";
// eslint-disable-next-line import/first
import { Stepper } from "../core/stepper";

const noop = () => {};
const render = (node: React.ReactElement) => {
  let renderer: any;
  act(() => {
    renderer = TestRenderer.create(node);
  });
  return renderer;
};
const style = (n: any) => StyleSheet.flatten(n.props.style);
const textNamed = (renderer: any, s: string) =>
  renderer.root.findAll((n: any) => n.type === RNText && n.props.children === s)[0];

describe("Chip count (B1)", () => {
  it.each([
    [false, "PlusJakartaSans-Medium"],
    [true, "PlusJakartaSans-SemiBold"],
  ])("selected=%s: one run, two spaces, the count nested in textDim at the label's weight", (selected, face) => {
    const r = render(<Chip label="Ready" count="3" selected={selected} onPress={noop} accessibilityLabel="Ready, 3" />);
    const runs = r.root.findAll((n: any) => n.type === RNText);
    // Outer label run holds the label, the two spaces and the nested count: no sibling Text.
    const outer = runs[0];
    const flat = (c: any): string =>
      Array.isArray(c) ? c.map(flat).join("") : typeof c === "string" ? c : c?.props ? flat(c.props.children) : "";
    expect(flat(outer.props.children)).toBe("Ready  3");
    const count = textNamed(r, "3");
    expect(outer.findAll((n: any) => n === count)).toHaveLength(1);
    expect(style(count).color).toBe(lightColors.textDim);
    expect(style(count).fontFamily).toBe(style(outer).fontFamily);
    expect(String(style(outer).fontFamily)).toContain(face.split("-")[1]);
    expect(r.root.findByProps({ accessibilityLabel: "Ready, 3" })).toBeTruthy();
  });

  it("without count draws the label alone (DevKit 2073:14384/14386 unchanged)", () => {
    const r = render(<Chip label="Ready" onPress={noop} />);
    expect(r.root.findAll((n: any) => n.type === RNText)).toHaveLength(1);
  });
});

describe("Button labelWeight (B2)", () => {
  const weight = (variant: any, labelWeight?: "semibold") =>
    resolveButtonStyle({ variant, size: "compact", blocked: false, labelWeight }, lightColors, false).label.fontWeight;
  it("SemiBold only on warning; default stays Bold", () => {
    expect(weight("warning")).toBe("font-bold");
    expect(weight("warning", "semibold")).toBe("font-semibold");
    expect(weight("ghost", "semibold")).toBe("font-bold");
    expect(weight("primary", "semibold")).toBe("font-semibold");
    const r = render(
      <Button variant="warning" size="compact" labelWeight="semibold" onPress={noop}>
        Sign out
      </Button>
    );
    expect(String(style(textNamed(r, "Sign out")).fontFamily)).toContain("SemiBold");
  });
});

describe("BottomBar disabledTone (B3)", () => {
  const bar = (disabled: boolean, disabledTone?: "brandPanelLine") =>
    render(
      <BottomBar
        layout="cta-text"
        primary={{ label: "Continue", onPress: noop }}
        secondary={{ label: "I'll fill it in myself", onPress: noop, disabled, disabledTone }}
      />
    );
  const link = (r: any) => style(textNamed(r, "I'll fill it in myself"));

  it("a blocked link with disabledTone is #CAC8F7, 14/21 Bold", () => {
    const s = link(bar(true, "brandPanelLine"));
    expect(s.color).toBe("#CAC8F7");
    expect(s).toMatchObject({ fontSize: 14, lineHeight: 21 });
    expect(String(s.fontFamily)).toContain("Bold");
  });

  it("in dark, where brandPanelLine is unreadable on the bar, it is textDim", () => {
    mockDark = true;
    const s = link(bar(true, "brandPanelLine"));
    mockDark = false;
    expect(s.color).toBe(darkColors.textDim);
  });

  it("live, or without disabledTone, keeps the kit colours", () => {
    expect(link(bar(false, "brandPanelLine")).color).toBe(lightColors.brandText);
    expect(link(bar(true)).color).toBe(lightColors.textDim);
  });
});

describe("one OutlineLabel (B4, B5)", () => {
  it("is exported from bottom-bar and the copies are gone", () => {
    const src = (p: string) => fs.readFileSync(path.join(__dirname, p), "utf8");
    expect(src("../core/sheet-footer.tsx")).not.toMatch(/function OutlineLabel/);
    expect(src("../../screens/booking/fault-report.tsx")).not.toMatch(/function OutlineLabel/);
    expect(src("../booking/end-early-sheet.tsx")).toMatch(/label: "Try again", variant: "outline"/);
  });

  it("16/24 SemiBold; no tone resolves to the old fault-report colour, neutral to the bar's", () => {
    const c = (tone?: any) => style(textNamed(render(<OutlineLabel label="Go" tone={tone} />), "Go"));
    expect(c()).toMatchObject({ fontSize: 16, lineHeight: 24, color: lightColors.brandText });
    expect(c("neutral").color).toBe(lightColors.text);
  });

  it("SheetFooter's outline primary draws it in the kit Secondary box, brand label (2089:29262)", () => {
    const r = render(<SheetFooter primary={{ label: "Try again", variant: "outline", onPress: noop }} />);
    expect(style(textNamed(r, "Try again"))).toMatchObject({ fontSize: 16, lineHeight: 24, color: lightColors.brandText });
  });
});

describe("Stepper and CheckBox dark-only fills (B6, B7)", () => {
  const stepperFill = (compact?: boolean) =>
    style(render(<Stepper label="Closer" onPress={noop} disabled={false} compact={compact}>{null}</Stepper>).root.findByProps({ accessibilityLabel: "Closer" })).backgroundColor;
  const boxFill = () => {
    const r = render(<CheckBox checked={false} onPress={noop} size={24} offLine="brandPanelLine" />);
    return style(r.root.findAllByType(View).find((n: any) => style(n)?.borderRadius === 6)).backgroundColor;
  };

  it("light: unchanged (surface)", () => {
    mockDark = false;
    expect(stepperFill()).toBe(lightColors.surface);
    expect(stepperFill(true)).toBe(lightColors.surface);
    expect(boxFill()).toBe(lightColors.surface);
  });

  it("dark: the default disc and the brandPanelLine box go clear; compact keeps surface", () => {
    mockDark = true;
    try {
      expect(stepperFill()).toBe("transparent");
      expect(stepperFill(true)).toBe(darkColors.surface);
      expect(boxFill()).toBe("transparent");
    } finally {
      mockDark = false;
    }
  });
});
