import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
// No type package for it is installed (it comes with jest-expo); the tests only need create and act.
// @ts-ignore
import TestRenderer, { act } from "react-test-renderer";

// "What comes with it" (2168:31080/31313, ENG-459): rows are OptionRow, so the old tick row's haptic and the shop's own
// item (tap removes it, X and "Removes it" hint, no frame draws it) are kept by included-items itself.
const mockTap = jest.fn();
let mockChecklist: any;

jest.mock("@/backend/list-flow/checklist", () => ({ useCategoryChecklist: () => mockChecklist }));
jest.mock("@/lib/haptics", () => ({ tapFeedback: () => mockTap() }));
jest.mock("@/lib/toast", () => ({ toast: { error: jest.fn() } }));
jest.mock("@/lib/theme", () => {
  const { lightColors } = require("@/lib/design-tokens");
  return { useTheme: () => ({ color: lightColors, isDark: false }) };
});
jest.mock("react-native-heroicons/outline", () => {
  const { View } = require("react-native");
  return { CheckIcon: () => null, XMarkIcon: () => <View testID="remove-x" /> };
});
jest.mock("@/components/core", () => {
  const { Pressable, Text: T, View } = require("react-native");
  return {
    Text: ({ children }: any) => <T>{children}</T>,
    Button: ({ children, onPress }: any) => (
      <Pressable accessibilityLabel={children} onPress={onPress}>
        <T>{children}</T>
      </Pressable>
    ),
    TextField: ({ hint }: any) => (
      <View>
        <T>{hint}</T>
      </View>
    ),
  };
});

// eslint-disable-next-line import/first
import { IncludedItemsSection } from "../included-items";

const OPTIONS = {
  included_items: ["Body", "Battery", "Charger", "Strap"],
  extra_items: ["64 GB card", "Spare battery"],
  handover_only_items: ["Lens cloth"],
};

const render = (items: any, onChange = jest.fn()) => {
  let r: any;
  act(() => {
    r = TestRenderer.create(<IncludedItemsSection categoryId={9201} items={items} onChange={onChange} />);
  });
  return { r, onChange };
};
const row = (r: any, label: string) =>
  r.root.find((n: any) => n.props.accessibilityLabel === label && n.props.accessibilityRole === "checkbox");

beforeEach(() => {
  jest.clearAllMocks();
  mockChecklist = { data: OPTIONS, isLoading: false, isError: false, refetch: jest.fn() };
});

describe("IncludedItemsSection", () => {
  it("draws the frame's ticks, dividers and count (2168:31080)", () => {
    const { r } = render({
      included_items: ["Body", "Battery", "Charger", "Strap", "64 GB card"],
      handover_only_items: ["Lens cloth"],
    });
    const checked = (l: string) => row(r, l).props.accessibilityState.checked;
    expect(["Body", "Battery", "Charger", "Strap", "64 GB card", "Lens cloth"].every(checked)).toBe(true);
    expect(checked("Spare battery")).toBe(false);
    // A hairline under every row but each group's last.
    const border = (l: string) => row(r, l).props.style.borderBottomWidth;
    expect(["Body", "Strap", "64 GB card", "Spare battery", "Lens cloth"].map(border)).toEqual([1, 0, 1, 0, 0]);
    const texts = r.root.findAll((n: any) => typeof n.props.children === "string").map((n: any) => n.props.children);
    expect(texts).toContain("5 of 20 items");
  });

  it("a tick keeps the haptic and hands back the new lists", () => {
    const { r, onChange } = render(null);
    act(() => row(r, "Spare battery").props.onPress());
    expect(mockTap).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({
      included_items: ["Body", "Battery", "Charger", "Strap", "Spare battery"],
      handover_only_items: [],
    });
  });

  it("the shop's own item: ticked, X, 'Removes it', and a tap removes it", () => {
    const { r, onChange } = render({ included_items: ["Body", "Tripod"], handover_only_items: [] });
    const own = row(r, "Tripod");
    expect(own.props.accessibilityState.checked).toBe(true);
    expect(own.props.accessibilityHint).toBe("Removes it");
    expect(own.findAll((n: any) => n.props.testID === "remove-x" && typeof n.type === "string")).toHaveLength(1);
    expect(r.root.findAll((n: any) => n.props.testID === "remove-x" && typeof n.type === "string")).toHaveLength(1);
    // The group's last row, after the four standard ones: Strap keeps its divider, the own item has none.
    expect(row(r, "Strap").props.style.borderBottomWidth).toBe(1);
    expect(own.props.style.borderBottomWidth).toBe(0);
    act(() => own.props.onPress());
    expect(mockTap).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ included_items: ["Body"], handover_only_items: [] });
  });

  it("a failed read: the quiet error and Try again (2168:31313)", () => {
    mockChecklist = { data: undefined, isLoading: false, isError: true, refetch: jest.fn() };
    const { r } = render(null);
    const texts = r.root.findAll((n: any) => typeof n.props.children === "string").map((n: any) => n.props.children);
    expect(texts).toContain("We couldn't load the list.");
    act(() => r.root.find((n: any) => n.props.accessibilityLabel === "Try again").props.onPress());
    expect(mockChecklist.refetch).toHaveBeenCalled();
  });
});
