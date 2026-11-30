import { describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { StyleSheet, Text } from "react-native";
// No type package for it is installed (it comes with jest-expo); the tests only need create and act.
// @ts-ignore
import TestRenderer, { act } from "react-test-renderer";

jest.mock("@/lib/theme", () => {
  const { lightColors } = require("@/lib/design-tokens");
  return { useTheme: () => ({ color: lightColors, isDark: false }) };
});
jest.mock("@/lib/haptics", () => ({ tapFeedback: () => {} }));
jest.mock("@/components/core/use-press-feedback", () => ({
  usePressFeedback: () => ({ onPressIn: () => {}, onPressOut: () => {}, pressStyle: null }),
}));
// The barrel pulls in the whole kit (and AsyncStorage through it); the editor uses two of its components.
jest.mock("@/components/core", () => ({
  BottomBar: require("@/components/core/bottom-bar").BottomBar,
  Text: require("@/components/core/text").Text,
}));
jest.mock("@/lib/use-keyboard-inset", () => ({ useKeyboardInset: () => 0 }));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));

// eslint-disable-next-line import/first
import { lightColors } from "@/lib/design-tokens";
// eslint-disable-next-line import/first
import { DateRange, UnavailabilityEditor } from "../unavailability-editor";

const render = (props: Partial<React.ComponentProps<typeof UnavailabilityEditor>> = {}) => {
  let renderer: any;
  act(() => {
    renderer = TestRenderer.create(
      <UnavailabilityEditor submitLabel="Update" onSubmit={() => {}} today="2026-11-22" {...props} />
    );
  });
  return renderer;
};
const style = (node: any) => StyleSheet.flatten(node.props.style);
/** The day's touchable: the node labelled with its ISO date that carries the cell style. */
const dayCell = (renderer: any, iso: string) =>
  renderer.root.findAll((node: any) => node.props.accessibilityLabel === iso && node.props.style)[0];
const dayLabel = (renderer: any, iso: string) => dayCell(renderer, iso).findByType(Text);
/** The nearest ancestor of a label that says whether it is disabled. */
const buttonOf = (renderer: any, copy: string) => {
  let node = renderer.root.findAll((n: any) => n.type === Text && n.props.children === copy)[0];
  while (node && node.props.accessibilityState === undefined) node = node.parent;
  return node;
};

describe("UnavailabilityEditor on the 2.1 frames (ENG-436, 2095:23328 / 2095:23467)", () => {
  it("draws a seeded range as one danger pill and enables Add date log", () => {
    const renderer = render({ initialSelection: { startDate: "2026-11-27", endDate: "2026-11-28" } });
    const start = style(dayCell(renderer, "2026-11-27"));
    const end = style(dayCell(renderer, "2026-11-28"));
    expect(start).toMatchObject({ backgroundColor: lightColors.dangerStrong, borderTopLeftRadius: 20, borderTopRightRadius: 0 });
    expect(end).toMatchObject({ backgroundColor: lightColors.dangerStrong, borderTopLeftRadius: 0, borderTopRightRadius: 20 });
    expect(style(dayLabel(renderer, "2026-11-27")).color).toBe("#FFFFFF");
    expect(buttonOf(renderer, "Add date log").props.accessibilityState.disabled).toBeFalsy();
  });

  it("keeps Add date log disabled with nothing picked", () => {
    const renderer = render();
    expect(buttonOf(renderer, "Add date log").props.accessibilityState.disabled).toBe(true);
  });

  it("dims the days before the seeded today and draws today in brand", () => {
    const renderer = render();
    expect(style(dayLabel(renderer, "2026-11-21")).color).toBe(lightColors.textDim);
    expect(style(dayLabel(renderer, "2026-11-23")).color).toBe(lightColors.text);
    expect(style(dayLabel(renderer, "2026-11-22")).color).toBe(lightColors.brandText);
  });

  it("draws a range's middle days as the wash with the danger label", () => {
    const ranges: DateRange[] = [{ startDate: "2026-11-24", endDate: "2026-11-26" }];
    const renderer = render({ initialRanges: ranges });
    expect(style(dayCell(renderer, "2026-11-25")).backgroundColor).toBe(lightColors.dangerWash);
    expect(style(dayLabel(renderer, "2026-11-25")).color).toBe(lightColors.dangerStrong);
  });

  it("still removes a range", () => {
    const onSubmit = jest.fn();
    const renderer = render({
      onSubmit,
      initialRanges: [
        { startDate: "2026-11-24", endDate: "2026-11-26" },
        { startDate: "2026-11-29", endDate: "2026-11-30" },
      ],
    });
    const remove = renderer.root.findAll(
      (node: any) => node.props.accessibilityLabel === "Remove Nov 24, 2026 - Nov 26, 2026" && node.props.onPress
    )[0];
    act(() => remove.props.onPress());
    let update = buttonOf(renderer, "Update");
    while (typeof update.props.onPress !== "function") update = update.parent;
    act(() => update.props.onPress());
    expect(onSubmit).toHaveBeenCalledWith([{ startDate: "2026-11-29", endDate: "2026-11-30" }]);
  });
});
