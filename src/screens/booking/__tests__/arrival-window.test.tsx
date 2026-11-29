import { afterEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
// @ts-ignore: no type package for it (it comes with jest-expo); the test only needs create and act.
import TestRenderer, { act } from "react-test-renderer";

// BookingWindow under the ENG-430 design seed: `design.picked` starts the pick at that window, as a tap would
// (2089:34317), and is ignored outside __DEV__. Each window is the kit Chip as a radio (2089:34317 "Window"). Confirm is
// never pressed, so no window is set.
let mockParams: any;
const SLOTS = [
  { start: "2026-10-24T04:30:00Z", end: "2026-10-24T05:30:00Z" },
  { start: "2026-10-24T05:30:00Z", end: "2026-10-24T06:30:00Z" },
];
const mockBooking = {
  number: "RN-24831",
  stage: "confirmed",
  delivery_mode: "pickup",
  delivered_by: "shop",
  first_day: "2026-10-24",
  shop: { name: "SkyHire Rentals", hours_first_day: { open: "10:00", close: "20:00" } },
  window: null,
  window_request: null,
};
const mockSetWindow = jest.fn();

jest.mock("@/backend/bookings", () => ({
  bookingQueryKey: (n: string) => ["booking", n],
  fetchWindows: jest.fn(),
  requestWindowChange: jest.fn(),
  setWindow: (...args: unknown[]) => mockSetWindow(...args),
  useBooking: () => ({ data: mockBooking, isError: false, refetch: jest.fn() }),
}));
jest.mock("react-query", () => ({
  useQuery: () => ({ data: { day: "2026-10-24", windows: SLOTS }, isError: false, refetch: jest.fn() }),
  useQueryClient: () => ({ setQueryData: jest.fn() }),
}));
jest.mock("@react-navigation/native", () => ({ useRoute: () => ({ params: mockParams }) }));
jest.mock("@/lib/types", () => ({ useTypedNavigation: () => ({ goBack: jest.fn() }) }));
jest.mock("@/lib/toast", () => ({ toast: { success: jest.fn() } }));
jest.mock("@/components/booking/parts", () => {
  const { View } = require("react-native");
  const Pass = ({ children }: any) => <View>{children}</View>;
  return { BookingLoadError: () => null, BookingLoading: () => null, BottomBar: Pass, Notice: Pass };
});
jest.mock("@/components/core", () => {
  const { Text, View } = require("react-native");
  return {
    Button: ({ children }: any) => <Text testID="confirm">{children}</Text>,
    Chip: (props: any) => <View testID="chip" {...props} />,
    SubpageHeader: () => null,
    Text: ({ children }: any) => <Text>{children}</Text>,
  };
});
jest.mock("@/components/core/checkbox", () => ({ CheckBox: () => null }));
jest.mock("@/components/core/non-scrollable-container", () => {
  const { View } = require("react-native");
  return { NonScrollableContainer: ({ children }: any) => <View>{children}</View> };
});

// eslint-disable-next-line import/first
import ArrivalWindowScreen from "../arrival-window";

let renderer: any;
const render = (design?: object) => {
  mockParams = { number: "RN-24831", ...(design ? { design } : {}) };
  act(() => {
    renderer = TestRenderer.create(<ArrivalWindowScreen />);
  });
};
const g = globalThis as { __DEV__?: boolean };
afterEach(() => {
  act(() => renderer?.unmount());
  g.__DEV__ = true;
});
const chips = () => renderer.root.findAll((n: any) => n.props.testID === "chip" && typeof n.type !== "string");
const selected = () => chips().filter((c: any) => c.props.selected).map((c: any) => c.props.label);
const confirm = () => renderer.root.find((n: any) => n.props.testID === "confirm" && typeof n.type !== "string");

describe("BookingWindow", () => {
  it("draws each window as a kit Chip radio, 44pt with its hitSlop", () => {
    render();
    expect(chips()).toHaveLength(2);
    expect(chips()[0].props).toMatchObject({
      label: "10:00\u00A0– 11:00\u00A0am",
      accessibilityRole: "radio",
      accessibilityState: { checked: false, disabled: false },
      hitSlop: { top: 2, bottom: 2 },
    });
    expect(typeof chips()[0].props.onPress).toBe("function");
  });

  it("starts a fixed-width window chip's label at x17 (align start, ENG-440-B); a night chip stays centred and unsized", () => {
    // 2:00 – 3:00 am IST: a night slot, which keeps the kit padding and may wrap.
    SLOTS.push({ start: "2026-10-24T20:30:00Z", end: "2026-10-24T21:30:00Z" });
    try {
      render();
      const [day, , night] = chips();
      expect(typeof day.props.width).toBe("number");
      expect(day.props.align).toBe("start");
      expect(night.props.width).toBeUndefined();
      expect(night.props.align).toBeUndefined();
    } finally {
      SLOTS.pop();
    }
  });

  it("picked: starts the pick at the seeded window", () => {
    render({ picked: SLOTS[0].start });
    expect(selected()).toEqual(["10:00\u00A0– 11:00\u00A0am"]);
    expect(chips()[0].props.accessibilityState).toMatchObject({ checked: true });
    expect(confirm().props.children).toBe("Confirm 10:00\u00A0– 11:00\u00A0am");
  });

  it("without a seed nothing is picked", () => {
    render();
    expect(selected()).toEqual([]);
    expect(confirm().props.children).toBe("Pick a time");
  });

  it("ignores the seed outside __DEV__", () => {
    g.__DEV__ = false;
    render({ picked: SLOTS[0].start });
    expect(selected()).toEqual([]);
  });

  it("a tap picks the window and sets nothing", () => {
    render();
    act(() => chips()[1].props.onPress());
    expect(selected()).toEqual(["11:00\u00A0am\u00A0– 12:00\u00A0pm"]);
    expect(mockSetWindow).not.toHaveBeenCalled();
  });
});
