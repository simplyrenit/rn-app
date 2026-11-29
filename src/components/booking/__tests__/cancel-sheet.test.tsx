import { afterEach, describe, expect, it, jest } from "@jest/globals";
import React, { createRef } from "react";
import { Text } from "react-native";
// @ts-ignore: no type package for it (it comes with jest-expo); the test only needs create and act.
import TestRenderer, { act } from "react-test-renderer";

// CancelSheet drawn as Sheet · Confirm destructive (ENG-430, 05 2089:32636). The outcome is served by a mock; the
// cancel itself (`cancelBooking`) is never pressed. Covers the 06 callers' basket head and the courier words too.
const mockFetch = jest.fn<() => Promise<unknown>>();
const mockCancel = jest.fn();
const mockPresent = jest.fn();

jest.mock("@/backend/bookings", () => ({
  bookingQueryKey: (n: string) => ["booking", n],
  cancelBooking: (...args: unknown[]) => mockCancel(...args),
  fetchCancelOutcome: () => mockFetch(),
  readUntilRefund: jest.fn(),
}));
jest.mock("@/components/core", () => {
  const { Text: RNText } = require("react-native");
  return {
    Button: ({ children, onPress }: any) => <RNText onPress={onPress}>{children}</RNText>,
    Skeleton: () => null,
    Text: ({ children, onTextLayout }: any) => <RNText onTextLayout={onTextLayout}>{children}</RNText>,
  };
});
jest.mock("@/components/core/confirm-sheet", () => ({ confirmSheetHeight: (title: number) => 200 + 24 * title }));
jest.mock("@/components/core/sheet-header", () => {
  const { Text: RNText } = require("react-native");
  return { SheetHeader: ({ title }: any) => <RNText>{title}</RNText> };
});
jest.mock("@/components/core/custom-bottom-sheet-modal", () => {
  const { forwardRef, useImperativeHandle } = require("react");
  const { View } = require("react-native");
  return {
    __esModule: true,
    default: forwardRef(({ children }: any, ref: any) => {
      useImperativeHandle(ref, () => ({ present: mockPresent, dismiss: jest.fn() }));
      return <View testID="sheet">{children}</View>;
    }),
  };
});
jest.mock("@gorhom/bottom-sheet", () => ({}));
jest.mock("@/lib/theme", () => {
  const { lightColors } = require("@/lib/design-tokens");
  return { useTheme: () => ({ color: lightColors, isDark: false }) };
});
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock("react-query", () => ({ useQueryClient: () => ({ setQueryData: jest.fn(), invalidateQueries: jest.fn() }) }));
jest.mock("@/lib/toast", () => ({ toast: { success: jest.fn() } }));

// eslint-disable-next-line import/first
import { fixtures } from "@/dev/design-fixtures/05-booking";
// eslint-disable-next-line import/first
import { CancelSheet, CancelSheetHandle } from "../cancel-sheet";

const fixture = fixtures["2089:32636"].responses;
const outcome = (fixture["GET /api/bookings/RN-24831/cancel/"] as { outcome: any }).outcome;
const booking = fixture["GET /api/bookings/RN-24831/"] as any;
const line = (id: number, title: string) => ({
  id,
  n: id,
  ref: `RN-24831·${id}`,
  product: { name: title, title, cover_image: null },
  rent: "600.00",
  deposit: "500.00",
  state: "live",
});
const basket = { ...booking, lines: [line(1, "Bluetooth speaker"), line(2, "Wireless mic")] };

let renderer: any;
const sheet = createRef<CancelSheetHandle>();
const render = (props: object = {}) => {
  act(() => {
    renderer = TestRenderer.create(<CancelSheet ref={sheet} number="RN-24831" {...props} />);
  });
};
// The hidden measuring copy's layout callbacks, as the native side would fire them.
const measure = () =>
  act(() => {
    renderer.root
      .findAll((n: any) => typeof n.type === "string" && n.props.onTextLayout)
      .forEach((n: any) => n.props.onTextLayout({ nativeEvent: { lines: [{}] } }));
    renderer.root
      .findAll((n: any) => typeof n.type === "string" && n.props.onLayout)
      .forEach((n: any) => n.props.onLayout({ nativeEvent: { layout: { height: 40 } } }));
  });
const texts = () => renderer.root.findAllByType(Text).map((n: any) => n.props.children);
const flush = () => act(async () => undefined);
afterEach(() => {
  act(() => renderer?.unmount());
  mockFetch.mockReset();
  mockPresent.mockClear();
});

describe("CancelSheet", () => {
  it("a ringing request: the frame's title, line and buttons", async () => {
    mockFetch.mockResolvedValue(outcome);
    render();
    act(() => sheet.current!.present());
    await flush();
    expect(texts()).toEqual(
      expect.arrayContaining([
        "Cancel this request?",
        "₹99 goes back to UPI asha@okhdfc. Expect it in 3 to 5 working days.",
        "Cancel request",
        "Keep it",
      ])
    );
  });

  it("presentWhenReady opens only once the outcome is in and measured", async () => {
    let resolve: (value: unknown) => void = () => undefined;
    mockFetch.mockReturnValue(new Promise((r) => (resolve = r)));
    render();
    act(() => sheet.current!.presentWhenReady!());
    measure();
    expect(mockPresent).not.toHaveBeenCalled();
    resolve(outcome);
    await flush();
    expect(mockPresent).not.toHaveBeenCalled();
    measure();
    expect(mockPresent).toHaveBeenCalledTimes(1);
  });

  it("a failed read offers Try again and no cancel", async () => {
    mockFetch.mockRejectedValue({ response: { status: 500, data: {} } });
    render();
    act(() => sheet.current!.present());
    await flush();
    expect(texts()).toContain("Try again");
    expect(texts()).not.toContain("Cancel request");
  });

  it("a basket says the cancel covers every item and that they stay in the cart", async () => {
    mockFetch.mockResolvedValue(outcome);
    render({ booking: basket });
    act(() => sheet.current!.present());
    await flush();
    const all = texts().join(" | ");
    expect(all).toMatch(/Stops the request for/);
    expect(all).toContain("Your 2 items stay in your cart.");
  });

  it("a courier booking never says the courier fee goes to the owner", async () => {
    mockFetch.mockResolvedValue({ ...outcome, case: "inside_24h", to_owner: "650.00", to_owner_delivery: "100.00" });
    render({ courier: true });
    act(() => sheet.current!.present());
    await flush();
    expect(texts().join(" ")).toContain("one day's rent");
    expect(texts().join(" ")).not.toContain("delivery fee");
  });

  it("pay-rent's basket (06 2089:33177, one item left out): the shop's partial answer, the free way out and the cart", async () => {
    const { fixtures: six } = require("@/dev/design-fixtures/06-booking");
    const basket06 = six["2089:33177"].responses["GET /api/bookings/RN-24907/"];
    mockFetch.mockResolvedValue({ ...outcome, case: "shop_changed" });
    render({ number: "RN-24907", booking: basket06 });
    act(() => sheet.current!.present());
    await flush();
    const all = texts().join(" | ");
    expect(all).toContain("GameZone Rentals can do 2 of your 3 items");
    expect(all).toContain("The Meta VR Glasses is not available, so you can leave for free.");
    expect(all).toContain("All 3 items stay in your cart.");
    expect(all).toContain("Cancel · ₹99 back");
  });

  it("never cancels by itself", async () => {
    mockFetch.mockResolvedValue(outcome);
    render();
    act(() => sheet.current!.presentWhenReady!());
    await flush();
    measure();
    expect(mockCancel).not.toHaveBeenCalled();
  });
});
