import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { Text } from "react-native";
// @ts-ignore: no type package for it (it comes with jest-expo); the test only needs create and act.
import TestRenderer, { act } from "react-test-renderer";

// ENG-432 G3: Extend as 07 2089:29085 draws it, and its dev-only `design.extra` seed (seeded, unseeded, release).
let mockBooking: any;
let mockParams: any;
jest.mock("@/backend/bookings", () => ({ useBooking: () => ({ data: mockBooking }) }));
jest.mock("@/components/booking/parts", () => {
  const { Text: T, View } = require("react-native");
  return {
    BookingLoadError: () => null,
    BookingLoading: () => null,
    BottomBar: ({ children }: any) => <View>{children}</View>,
    Notice: ({ children }: any) => <T>{children}</T>,
  };
});
jest.mock("@/components/core", () => {
  const { Text: T } = require("react-native");
  return {
    Button: ({ children }: any) => <T>{children}</T>,
    SubpageHeader: ({ title }: any) => <T>{title}</T>,
    Text: ({ children }: any) => <T>{children}</T>,
  };
});
jest.mock("@/components/core/non-scrollable-container", () => {
  const { View } = require("react-native");
  return { NonScrollableContainer: ({ children }: any) => <View>{children}</View> };
});
jest.mock("@/lib/haptics", () => ({ tapFeedback: jest.fn() }));
jest.mock("@/lib/theme", () => {
  const { lightColors } = require("@/lib/design-tokens");
  return { useTheme: () => ({ color: lightColors, isDark: false }) };
});
jest.mock("@/lib/types", () => ({ useTypedNavigation: () => ({ navigate: jest.fn() }) }));
jest.mock("@react-navigation/native", () => ({ useRoute: () => ({ params: mockParams }) }));

// eslint-disable-next-line import/first
import { fixtures } from "@/dev/design-fixtures/07-monthly";
// eslint-disable-next-line import/first
import ExtendScreen from "../extend";

const g = globalThis as { __DEV__?: boolean };
const fixture = fixtures["2089:29085"];
let renderer: any;
const open = (params: any) => {
  mockParams = params;
  mockBooking = (fixture.responses as Record<string, unknown>)["GET /api/bookings/RN-24831/"];
  act(() => {
    renderer = TestRenderer.create(<ExtendScreen />);
  });
};
const texts = () => renderer.root.findAllByType(Text).map((n: any) => n.props.children);
beforeEach(() => {
  g.__DEV__ = true;
});
afterEach(() => {
  act(() => renderer?.unmount());
  g.__DEV__ = true;
});

describe("ExtendScreen", () => {
  it("29085: the seeded 3 days, the frame's texts and the 52 steps", () => {
    open(fixture.params);
    expect(texts()).toEqual(
      expect.arrayContaining([
        "Extend",
        "How many more days?",
        "Your rental of the Bluetooth speaker ends on Mon 26 Oct.",
        "3 days",
        "New last day: Thu 29 Oct",
        "See the price",
      ])
    );
    const steps = renderer.root.findAll((n: any) => n.props.accessibilityLabel === "One day more" && n.props.style?.width);
    expect(steps[0].props.style).toEqual(expect.objectContaining({ width: 52, height: 52 }));
  });

  it("starts at 1 day unseeded", () => {
    open({ number: "RN-24831" });
    expect(texts()).toContain("1 day");
  });

  it("ignores the seed outside __DEV__", () => {
    g.__DEV__ = false;
    open(fixture.params);
    expect(texts()).toContain("1 day");
  });
});
