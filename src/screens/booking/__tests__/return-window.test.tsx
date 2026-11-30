import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { Text } from "react-native";
// @ts-ignore: no type package for it (it comes with jest-expo); the test only needs create and act.
import TestRenderer, { act } from "react-test-renderer";

// ENG-432 G1: the return window on its design fixtures (07 2089:22208, 31804, 31867; 2171:30925, 31003), and the
// `design` seed (first pick, day shown): seeded, unseeded, and ignored when `__DEV__` is false.
let mockParams: any;
let mockBody: any;
let mockWindows: any;

jest.mock("@/lib/theme", () => {
  const { lightColors } = require("@/lib/design-tokens");
  return { useTheme: () => ({ color: lightColors, isDark: false }) };
});
jest.mock("@react-navigation/native", () => ({ useRoute: () => ({ params: mockParams }) }));
jest.mock("@/lib/types", () => ({ useTypedNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }) }));
jest.mock("@/lib/toast", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
jest.mock("react-query", () => ({
  useQuery: () => ({ data: mockWindows, isError: false, refetch: jest.fn() }),
  useQueryClient: () => ({ setQueryData: jest.fn(), invalidateQueries: jest.fn() }),
}));
jest.mock("@/backend/bookings", () => ({
  askEarlyReturn: jest.fn(),
  setReturnWindow: jest.fn(),
  fetchReturnWindows: jest.fn(),
  bookingQueryKey: (n: string) => ["booking", n],
  useBooking: () => ({ data: mockBody, dataUpdatedAt: Date.now(), isError: false, refetch: jest.fn() }),
}));
jest.mock("@/components/booking/parts", () => {
  const { View, Text: RNText } = require("react-native");
  return {
    BookingLoadError: () => null,
    BookingLoading: () => null,
    Notice: ({ tone, title, children }: any) => (
      <View testID={`notice-${tone ?? "info"}`}>
        {title ? <RNText>{title}</RNText> : null}
        <RNText>{children}</RNText>
      </View>
    ),
  };
});
jest.mock("@/components/core/non-scrollable-container", () => {
  const { View } = require("react-native");
  return { NonScrollableContainer: ({ children }: any) => <View>{children}</View> };
});
jest.mock("@/components/core", () => {
  const { View, Text: RNText } = require("react-native");
  return {
    SubpageHeader: () => null,
    Text: ({ children }: any) => <RNText>{children}</RNText>,
    Button: ({ children }: any) => <RNText>{children}</RNText>,
    Chip: (props: any) => <RNText testID="chip" {...props}>{props.label}</RNText>,
    BottomBar: ({ primary, children }: any) => (
      <View testID="bar">{children ?? <RNText testID="primary" {...primary}>{primary.label}</RNText>}</View>
    ),
  };
});

// eslint-disable-next-line import/first
import { fixtures } from "@/dev/design-fixtures/07-return";
// eslint-disable-next-line import/first
import ReturnWindowScreen from "../return-window";

const g = globalThis as { __DEV__?: boolean };
let renderer: any;
const render = (id: string, params?: object) => {
  const fixture = fixtures[id];
  mockParams = params ?? fixture.params;
  mockBody = fixture.responses["GET /api/bookings/RN-24831/"];
  mockWindows = fixture.responses["GET /api/bookings/RN-24831/return-window/"];
  act(() => {
    renderer = TestRenderer.create(<ReturnWindowScreen />);
  });
  return renderer.root.findAllByType(Text).map((n: any) => n.props.children);
};
const chips = () => renderer.root.findAll((n: any) => n.props.testID === "chip" && typeof n.type !== "string");
const chosen = () => chips().filter((n: any) => n.props.selected).map((n: any) => n.props.label);
const primary = () => renderer.root.findAll((n: any) => n.props.testID === "primary" && typeof n.type !== "string")[0]?.props;

beforeEach(() => {
  g.__DEV__ = true;
});
afterEach(() => {
  act(() => renderer?.unmount());
  g.__DEV__ = true;
});

describe("ReturnWindowScreen, the last day's slots (2089:22208)", () => {
  it("draws the slot chips at the window's half width, 48 high and start-aligned, with 4:00 pm picked by the seed", () => {
    const texts = render("2089:22208");
    expect(texts).toContain("When should the rider collect it?");
    expect(texts).toContain("Mon 26 Oct · the Renit courier partner collects it in the window you pick");
    const slot = chips()[0].props;
    expect(slot).toMatchObject({ height: 48, align: "start", accessibilityRole: "radio" });
    // jest's window is 750 wide: (750 − 48 − 12) / 2.
    expect(slot.width).toBe(345);
    expect(chosen()).toEqual(["4:00\u00A0– 5:00\u00A0pm"]);
    expect(primary()).toMatchObject({ label: "Confirm 4:00\u00A0– 5:00\u00A0pm", disabled: false });
  });

  it("unseeded, nothing is picked and the bar says Pick a time", () => {
    render("2089:22208", { number: "RN-24831" });
    expect(chosen()).toEqual([]);
    expect(primary()).toMatchObject({ label: "Pick a time", disabled: true });
  });

  it("ignores the seed outside __DEV__", () => {
    g.__DEV__ = false;
    render("2089:22208");
    expect(chosen()).toEqual([]);
  });
});

describe("ReturnWindowScreen, notes", () => {
  it("2089:31804: no slot on the last day is a warning", () => {
    render("2089:31804");
    const warning = renderer.root.findAll((n: any) => n.props.testID === "notice-warning" && typeof n.type === "string");
    expect(warning).toHaveLength(1);
    expect(chips()).toHaveLength(6);
  });

  it("2089:31867: no slots left is a warning, not the info tone", () => {
    const texts = render("2089:31867");
    expect(texts).toContain("No return times are left. Call via Renit and the desk will set one with you.");
    expect(renderer.root.findAll((n: any) => n.props.testID === "notice-warning" && typeof n.type === "string")).toHaveLength(1);
  });
});

describe("ReturnWindowScreen, early days (ENG-442)", () => {
  it("2171:30925: the day row's 44 chips, Sun 8 Nov shown and 2:00 pm picked by the seed: an ask of the shop", () => {
    const texts = render("2171:30925");
    expect(texts).toContain("Return now");
    expect(texts).toContain("A rider comes about 4:00\u00A0– 5:00\u00A0pm today, once the shop accepts");
    const days = chips().filter((n: any) => n.props.accessibilityRole === "tab");
    expect(days.map((n: any) => n.props.label)).toEqual(["Today", "Sun 8 Nov", "Mon 9 Nov · last day"]);
    expect(days.every((n: any) => n.props.height === 44)).toBe(true);
    expect(chosen()).toEqual(["Sun 8 Nov", "2:00\u00A0– 3:00\u00A0pm"]);
    expect(texts).toContain(
      "Earlier than your last day, so the shop has 30 minutes to accept. Nothing is booked until it does. Returning early gives no refund."
    );
    expect(primary().label).toBe("Ask the shop for 2:00\u00A0– 3:00\u00A0pm Sun 8 Nov");
  });

  it("2171:31003: the open ask is the info notice; the last day is shown and nothing is picked", () => {
    const texts = render("2171:31003");
    expect(texts).toContain("Waiting for the shop");
    expect(renderer.root.findAll((n: any) => n.props.testID === "notice-brand" && typeof n.type === "string")).toHaveLength(1);
    expect(chosen()).toEqual(["Mon 9 Nov · last day"]);
    expect(primary()).toMatchObject({ label: "Pick a time", disabled: true });
  });
});

describe("Chip's height and align (ENG-432, additive)", () => {
  const { Chip } = jest.requireActual<typeof import("@/components/core/chip")>("@/components/core/chip");
  const { StyleSheet, TouchableOpacity } = jest.requireActual<typeof import("react-native")>("react-native");
  const style = (props: object) => {
    act(() => {
      renderer = TestRenderer.create(<Chip label="4:00 – 5:00 pm" onPress={() => {}} {...props} />);
    });
    return StyleSheet.flatten(renderer.root.findByType(TouchableOpacity).props.style);
  };

  it("with neither prop the chip is the kit's 40, padded 16 and centred, as before", () => {
    expect(style({})).toMatchObject({ minHeight: 40, paddingHorizontal: 16, justifyContent: "center" });
    expect(style({}).paddingLeft).toBeUndefined();
  });

  it("a slot: 48 high, the label on the 16 left padding, none on the right", () => {
    expect(style({ width: 165, height: 48, align: "start" })).toMatchObject({
      minHeight: 48,
      width: 165,
      paddingHorizontal: 0,
      paddingLeft: 16,
      justifyContent: "flex-start",
    });
  });
});
