import { afterAll, beforeAll, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { ActivityIndicator, StyleSheet, Text } from "react-native";
// No type package for it is installed (it comes with jest-expo); the tests only need create and act.
// @ts-ignore
import TestRenderer, { act } from "react-test-renderer";

// ENG-440 G3: SheetFooter's outline primary and danger link (K3), TaxonomyList variant="screen" (K9) and
// DateRangePicker variant="request" (K10).
jest.mock("@/lib/theme", () => {
  const { lightColors } = require("@/lib/design-tokens");
  return { useTheme: () => ({ color: lightColors, isDark: false }) };
});
jest.mock("@/lib/haptics", () => ({ tapFeedback: () => {}, selectionFeedback: () => {} }));
jest.mock("../core/use-press-feedback", () => ({
  usePressFeedback: () => ({ onPressIn: () => {}, onPressOut: () => {}, pressStyle: null }),
}));
jest.mock("@/components/core/use-press-feedback", () => ({
  usePressFeedback: () => ({ onPressIn: () => {}, onPressOut: () => {}, pressStyle: null }),
}));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
jest.mock("expo-image", () => ({ Image: () => null }));
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));
jest.mock("@/context/global-context", () => ({ useGlobalContext: () => ({ theme: "light", categories: [] }) }));
jest.mock("@gorhom/bottom-sheet", () => ({ BottomSheetFlatList: () => null, BottomSheetTextInput: () => null }));

// eslint-disable-next-line import/first
import { lightColors } from "@/lib/design-tokens";
// eslint-disable-next-line import/first
import { Button } from "../core/button";
// eslint-disable-next-line import/first
import { SheetFooter } from "../core/sheet-footer";
// eslint-disable-next-line import/first
import { TaxonomyList } from "../post/taxonomy-list";

const noop = () => {};
const create = (el: React.ReactElement) => {
  let renderer: any;
  act(() => {
    renderer = TestRenderer.create(el);
  });
  return renderer;
};
const textNode = (renderer: any, copy: string | number) =>
  renderer.root.findAll((n: any) => n.type === Text && n.props.children === copy)[0];
const flat = (node: any) => StyleSheet.flatten(node.props.style);

describe("SheetFooter (K3)", () => {
  it("draws Discard in dangerStrong when secondary.tone is danger (2094:25236)", () => {
    const r = create(
      <SheetFooter
        primary={{ label: "Continue", onPress: noop }}
        secondary={{ label: "Discard", onPress: noop, tone: "danger" }}
      />
    );
    expect(flat(textNode(r, "Discard")).color).toBe(lightColors.dangerStrong);
  });

  it("keeps the brand link by default", () => {
    const r = create(<SheetFooter primary={{ label: "Continue", onPress: noop }} secondary={{ label: "Cancel", onPress: noop }} />);
    expect(flat(textNode(r, "Cancel")).color).toBe(lightColors.brandText);
  });

  it("draws primary.variant outline as the neutral Secondary with the 16/24 SemiBold label (07 2089:29262)", () => {
    const r = create(<SheetFooter primary={{ label: "Try again", onPress: noop, variant: "outline" }} />);
    const button = r.root.findByType(Button);
    expect(button.props.variant).toBe("outline");
    expect(button.props.tone).toBe("neutral");
    const label = flat(textNode(r, "Try again"));
    expect(label.fontSize).toBe(16);
    expect(label.lineHeight).toBe(24);
  });
});

const CATEGORIES = [
  { title: "Appliances", slug: "appliances", dark_icon: null, light_icon: null, subcategories: [{ id: 1, title: "Washers" }] },
  { title: "Furniture", slug: "furniture", dark_icon: null, light_icon: null, subcategories: [] },
] as any[];

describe("TaxonomyList variant=screen (K9)", () => {
  const rows = (r: any) =>
    r.root.findAll((n: any) => n.props.accessibilityState && "busy" in n.props.accessibilityState && n.props.style);

  it("draws the kit List row: gap 16, a Medium label (2097:32382)", () => {
    const r = create(<TaxonomyList items={CATEGORIES} onSelect={noop} variant="screen" preferRemoteIcon={false} />);
    expect(flat(rows(r)[0]).gap).toBe(16);
    expect(flat(textNode(r, "Appliances")).fontFamily).toMatch(/Medium/);
  });

  it("keeps the sheet's gap 12 by default (10 2096:24835)", () => {
    const r = create(<TaxonomyList items={CATEGORIES} onSelect={noop} preferRemoteIcon={false} />);
    expect(flat(rows(r)[0]).gap).toBe(12);
  });

  it("draws the context row 56 high with a hairline (2097:32606) and keeps the busy spinner", () => {
    const r = create(
      <TaxonomyList
        items={CATEGORIES}
        onSelect={noop}
        variant="screen"
        contextLabel="Electronics & computing"
        onContextPress={noop}
        busyTitle="Furniture"
        hideIcon
      />
    );
    const context = r.root.findAll(
      (n: any) => n.props.style && flat(n).height === 56 && flat(n).borderBottomWidth === 1
    );
    expect(context.length).toBeGreaterThan(0);
    expect(r.root.findAllByType(ActivityIndicator)).toHaveLength(1);
  });
});

describe("DateRangePicker variant=request (K10, 2097:32832)", () => {
  // XDate keeps the Date it saw at load, so the picker is required after the clock is pinned.
  let DateRangePicker: typeof import("../core/date-range-picker").default;
  beforeAll(() => {
    jest.useFakeTimers({ now: new Date(2026, 10, 22, 10, 0, 0) });
    DateRangePicker = require("../core/date-range-picker").default;
  });
  afterAll(() => {
    jest.useRealTimers();
  });
  const render = (variant?: "request") =>
    create(
      <DateRangePicker
        startDate={new Date(Date.UTC(2026, 10, 27, 12))}
        endDate={new Date(Date.UTC(2026, 10, 29, 12))}
        onConfirm={noop}
        onCancel={noop}
        variant={variant}
      />
    );

  it("prints Sun..Sat and the range as D MMM whatever the locale", () => {
    const r = render("request");
    for (const day of ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]) expect(textNode(r, day)).toBeTruthy();
    expect(textNode(r, "27 Nov — 29 Nov")).toBeTruthy();
    expect(textNode(r, "S")).toBeUndefined();
  });

  it("draws the days 16/24 with the band's middle day in brand, and today as a ring", () => {
    const r = render("request");
    const middle = flat(textNode(r, 28));
    expect(middle.fontSize).toBe(16);
    expect(middle.color).toBe(lightColors.brandText);
    // The disc: the nearest ancestor of the numeral that draws a border.
    let disc = textNode(r, 22).parent;
    while (disc && !(disc.props.style && "borderWidth" in (flat(disc) ?? {}))) disc = disc.parent;
    expect(flat(disc).borderWidth).toBe(1.5);
    expect(flat(disc).borderColor).toBe(lightColors.line);
  });

  it("keeps the booking picker's single letters by default (2089:29905)", () => {
    const r = render();
    expect(textNode(r, "Sun")).toBeUndefined();
    expect(r.root.findAll((n: any) => n.type === Text && n.props.children === "S").length).toBe(2);
  });
});
