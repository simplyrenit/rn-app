import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { Text } from "react-native";
// @ts-ignore: no type package for it (it comes with jest-expo); the test only needs create and act.
import TestRenderer, { act } from "react-test-renderer";

// ENG-431 G2: the Get help sheet's design seed (06 2089:36633 "open", 36742 "sent") and its 2.1 look. `present()`
// resets `sent`, so the seed is applied after the reset (plan review #11); the real POST would only get the fixture's
// 409, so nothing is sent. Each seeded case is paired with the unseeded one, and a release build ignores the seed.
const mockPresent = jest.fn();
const mockSend = jest.fn();
const DESK = { open: "08:00", close: "24:00", is_open_now: true, text: "Every day, 8 am to midnight" };

jest.mock("@/backend/help", () => ({
  useHelp: () => ({ data: { desk: DESK, requests: [] }, isError: false }),
  helpQueryKey: (number: string) => ["help", number],
  sendHelp: (...args: unknown[]) => mockSend(...args),
  fetchHelp: jest.fn(),
}));
jest.mock("react-query", () => ({ useQueryClient: () => ({ invalidateQueries: jest.fn(), setQueryData: jest.fn() }) }));
jest.mock("@/lib/theme", () => {
  const { lightColors } = require("@/lib/design-tokens");
  return { useTheme: () => ({ color: lightColors, isDark: false }) };
});
// The sheet always draws its children here; `present` is what the seed must call.
jest.mock("@/components/core/custom-bottom-sheet-modal", () => {
  const R = require("react");
  return {
    __esModule: true,
    default: R.forwardRef(({ children }: any, ref: any) => {
      R.useImperativeHandle(ref, () => ({ present: mockPresent, dismiss: jest.fn() }));
      return children;
    }),
  };
});
jest.mock("@/components/core/sheet-header", () => {
  const { Text: T } = require("react-native");
  return { SheetHeader: ({ title }: any) => <T>{title}</T> };
});
jest.mock("@/components/core/sheet-footer", () => {
  const { Text: T, View } = require("react-native");
  return {
    SheetFooter: ({ primary, secondary }: any) => (
      <View>
        <T>{primary.label}</T>
        {secondary ? <T>{secondary.label}</T> : null}
      </View>
    ),
  };
});
jest.mock("@/components/core/list-row", () => {
  const { Text: T } = require("react-native");
  return { ListRow: ({ label, subLabel }: any) => <T>{`${label} | ${subLabel}`}</T> };
});
jest.mock("@/components/core", () => {
  const { Text: T } = require("react-native");
  return { Text: ({ children }: any) => <T>{children}</T> };
});
jest.mock("@/components/core/field", () => ({ useFieldSurfaceStyle: () => ({ borderWidth: 1 }) }));
jest.mock("@/components/booking/parts", () => {
  const { Text: T } = require("react-native");
  return { Pill: ({ label }: any) => <T>{label}</T> };
});
jest.mock("@/components/handover/parts", () => ({ LinkRow: () => null }));
jest.mock("@gorhom/bottom-sheet", () => ({ BottomSheetTextInput: () => null }));

// eslint-disable-next-line import/first
import { GetHelp } from "@/components/booking/get-help";

const booking = { number: "RN-24831", can: ["get_help"] };
let renderer: any;
const render = (seed?: "open" | "sent") => {
  act(() => {
    renderer = TestRenderer.create(<GetHelp booking={booking} layout="list" seed={seed} />);
  });
  act(() => {
    jest.advanceTimersByTime(300);
  });
  return renderer.root.findAllByType(Text).map((n: any) => n.props.children);
};
beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  act(() => renderer?.unmount());
  jest.useRealTimers();
  (global as any).__DEV__ = true;
  mockPresent.mockClear();
});

describe("GetHelp design seed", () => {
  it('"sent": opens once on Request sent, with Done and no Close; nothing is sent', () => {
    const texts = render("sent");
    expect(mockPresent).toHaveBeenCalledTimes(1);
    expect(texts).toContain("Request sent");
    expect(texts).toContain("Renit's desk has it and will phone you.");
    expect(texts).toContain("Done");
    expect(texts).not.toContain("Close");
    expect(mockSend).not.toHaveBeenCalled();
  });

  it('"open": opens once on a new request (36633)', () => {
    const texts = render("open");
    expect(mockPresent).toHaveBeenCalledTimes(1);
    expect(texts).toEqual(
      expect.arrayContaining([
        "Get help",
        "About booking RN-24831",
        "Renit's desk: Every day, 8 am to midnight",
        "Open now",
        "Tell Renit's desk what you need. There is no chat: the desk answers by phone.",
        "Send request",
        "Close",
      ])
    );
    expect(texts).not.toContain("Request sent");
  });

  it("unseeded: the sheet stays shut", () => {
    const texts = render();
    expect(mockPresent).not.toHaveBeenCalled();
    expect(texts).toContain("Get help | Renit's desk: Every day, 8 am to midnight");
  });

  it("release build: the seed is ignored", () => {
    (global as any).__DEV__ = false;
    render("sent");
    expect(mockPresent).not.toHaveBeenCalled();
  });
});
