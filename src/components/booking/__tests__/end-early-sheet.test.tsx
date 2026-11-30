import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import React, { createRef } from "react";
import { Text } from "react-native";
// @ts-ignore: no type package for it (it comes with jest-expo); the test only needs create and act.
import TestRenderer, { act } from "react-test-renderer";

// ENG-432 G3: the end-early sheet as 07 2089:22073 / 29135 / 29262 draw it, its measured snap height, the dev-only
// `present({ failed })` option, and RentalActive's `design.endEarly` seed that opens it. The quote is served by a
// mock; the end itself (`endEarly`) and the pay page are never pressed.
const mockFetch = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockPresent = jest.fn();
let mockSnap: unknown;
let mockParams: any;

jest.mock("@/backend/bookings", () => ({
  bookingQueryKey: (n: string) => ["booking", n],
  endEarly: jest.fn(),
  fetchEndEarly: (...args: unknown[]) => mockFetch(...args),
}));
jest.mock("@/components/booking/use-pay", () => ({ usePay: () => ({ phase: "idle", pay: jest.fn() }) }));
jest.mock("@/components/core", () => {
  const { Text: RNText } = require("react-native");
  return {
    Button: ({ children, onPress }: any) => <RNText onPress={onPress}>{children}</RNText>,
    Skeleton: () => null,
    Text: ({ children }: any) => <RNText>{children}</RNText>,
  };
});
jest.mock("@/components/core/sheet-header", () => {
  const { Text: RNText } = require("react-native");
  return { SheetHeader: ({ title }: any) => <RNText>{title}</RNText> };
});
jest.mock("@/components/core/sheet-footer", () => {
  const { Text: RNText, View } = require("react-native");
  return {
    SheetFooter: ({ primary, secondary }: any) => (
      <View testID="footer">
        <RNText testID={`primary:${primary.variant ?? "filled"}`} onPress={primary.onPress}>
          {primary.label}
        </RNText>
        <RNText>{secondary.label}</RNText>
      </View>
    ),
  };
});
jest.mock("@/components/core/custom-bottom-sheet-modal", () => {
  const { forwardRef, useImperativeHandle } = require("react");
  const { View } = require("react-native");
  return {
    __esModule: true,
    default: forwardRef(({ children, snapPoints }: any, ref: any) => {
      mockSnap = snapPoints;
      useImperativeHandle(ref, () => ({ present: mockPresent, dismiss: jest.fn() }));
      return <View testID="sheet">{children}</View>;
    }),
  };
});
jest.mock("@/components/shop/day-picker-modal", () => ({ DayPickerModal: () => null }));
jest.mock("@gorhom/bottom-sheet", () => ({}));
jest.mock("@/lib/theme", () => {
  const { lightColors } = require("@/lib/design-tokens");
  return { useTheme: () => ({ color: lightColors, isDark: false }) };
});
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 34 }) }));
jest.mock("react-query", () => ({
  useQueryClient: () => ({ setQueryData: jest.fn(), invalidateQueries: jest.fn(), getQueryData: () => undefined }),
}));
jest.mock("@/lib/toast", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
// RentalActive's other blocks: only its seed is under test here.
jest.mock("@react-navigation/native", () => ({ useRoute: () => ({ params: mockParams }) }));
jest.mock("@/lib/types", () => ({ useTypedNavigation: () => ({ navigate: jest.fn() }) }));
jest.mock("@/components/booking/get-help", () => ({ GetHelp: () => null }));
jest.mock("@/components/booking/items", () => ({ ItemList: () => null }));
jest.mock("@/components/booking/parts", () => {
  const { View } = require("react-native");
  return { BottomBar: () => null, Notice: () => null, Panel: ({ children }: any) => <View>{children}</View> };
});
jest.mock("@/components/booking/payment-schedule", () => ({ PaymentSchedule: () => null }));
jest.mock("@/components/claims/claim-rows", () => ({ ClaimRows: () => null }));
jest.mock("@/components/capture/record-card", () => ({ Records: () => null }));
jest.mock("@/components/handover/parts", () => ({ LinkRow: () => null, RiderContact: () => null }));
jest.mock("@/components/booking/use-server-now", () => ({ useServerNow: (iso: string) => new Date(iso) }));

// eslint-disable-next-line import/first
import { fixtures } from "@/dev/design-fixtures/07-monthly";
// eslint-disable-next-line import/first
import { RentalActive } from "@/screens/booking/rental-active";
// eslint-disable-next-line import/first
import { EndEarlySheet, EndEarlySheetHandle } from "../end-early-sheet";

const READ = "GET /api/bookings/RN-24907/";
const QUOTE = "GET /api/bookings/RN-24907/end-early/";
const of = (id: string) => fixtures[id].responses as Record<string, any>;

const g = globalThis as { __DEV__?: boolean };
let renderer: any;
const sheet = createRef<EndEarlySheetHandle>();
const render = (booking: any) => {
  act(() => {
    renderer = TestRenderer.create(<EndEarlySheet ref={sheet} booking={booking} />);
  });
};
// The body's layout, as the native side would report it.
const measure = (height: number) =>
  act(() => {
    renderer.root
      .findAll((n: any) => typeof n.type === "string" && n.props.onLayout)
      .forEach((n: any) => n.props.onLayout({ nativeEvent: { layout: { height } } }));
  });
const texts = () => renderer.root.findAllByType(Text).map((n: any) => n.props.children);
const flush = () => act(async () => undefined);

beforeEach(() => {
  g.__DEV__ = true;
});
afterEach(() => {
  act(() => renderer?.unmount());
  mockFetch.mockReset();
  mockPresent.mockClear();
  g.__DEV__ = true;
});

describe("EndEarlySheet", () => {
  it("22073: the notice owed, the frame's texts, and the snap from the measured body", async () => {
    mockFetch.mockResolvedValue(of("2089:22073")[QUOTE]);
    render(of("2089:22073")[READ]);
    act(() => sheet.current!.present());
    await flush();
    expect(texts()).toEqual(
      expect.arrayContaining([
        "End the rental early?",
        "You're in month 2 of a 3-month minimum. Ending now costs one more month's rent as notice.",
        "Notice · one month's rent",
        "₹1,800",
        "Rest of month 2 (to 24 Nov)",
        "Not refunded",
        "Months 3 to 6",
        "Cancelled",
        "You pay now",
        "Thu 5 Nov",
        "Not paid by the return day? It comes out of your deposit. The shop gets the notice month. CoolRent Appliances collects the LG 190 L refrigerator on Thu 5 Nov.",
        "Pay ₹1,800 and end the rental",
        "Keep renting",
      ])
    );
    // 22073's body is 407: the sheet is 614 less the frame's 21 home strip, plus the device inset.
    measure(407);
    expect(mockSnap).toEqual([614 - 21 + 34]);
  });

  it("29135: the minimum over, a paid month given back", async () => {
    mockFetch.mockResolvedValue(of("2089:29135")[QUOTE]);
    render(of("2089:29135")[READ]);
    act(() => sheet.current!.present());
    await flush();
    expect(texts()).toEqual(
      expect.arrayContaining([
        "Your minimum is over, so ending early costs nothing more.",
        "Rest of month 4 (to 24 Jan)",
        "Months 5 to 6",
        "Next month, already paid",
        "₹1,800 back",
        "₹0",
        "Mon 4 Jan",
        "CoolRent Appliances collects the LG 190 L refrigerator on Mon 4 Jan.",
        "End the rental on Mon 4 Jan",
      ])
    );
  });

  it("29262: present({ failed }) shows the failed quote without asking", () => {
    render(of("2089:29262")[READ]);
    act(() => sheet.current!.present({ failed: true }));
    expect(mockFetch).not.toHaveBeenCalled();
    expect(texts()).toEqual(
      expect.arrayContaining([
        "We couldn't work out what ending early costs. Check your connection and try again.",
        "Try again",
        "Keep renting",
      ])
    );
    // 29262 draws Try again as the kit Secondary (brand label): SheetFooter's outline primary (ENG-440-B B4).
    expect(renderer.root.findByProps({ testID: "primary:outline" }).props.children).toBe("Try again");
    measure(72);
    expect(mockSnap).toEqual([279 - 21 + 34]);
  });

  it("ignores the failed option outside __DEV__", async () => {
    g.__DEV__ = false;
    mockFetch.mockResolvedValue(of("2089:22073")[QUOTE]);
    render(of("2089:22073")[READ]);
    act(() => sheet.current!.present({ failed: true }));
    await flush();
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(texts()).not.toContain("Try again");
  });
});

describe("RentalActive design.endEarly seed", () => {
  const booking = of("2089:22073")[READ];
  const mount = () => {
    act(() => {
      renderer = TestRenderer.create(<RentalActive booking={booking} receivedAt={Date.now()} />);
    });
    act(() => {
      jest.advanceTimersByTime(400);
    });
  };
  beforeEach(() => {
    jest.useFakeTimers();
    mockFetch.mockResolvedValue(of("2089:22073")[QUOTE]);
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it("opens the sheet once when seeded", () => {
    mockParams = { number: "RN-24907", design: { endEarly: true } };
    mount();
    expect(mockPresent).toHaveBeenCalledTimes(1);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('"failed" opens it on the failed quote without asking', () => {
    mockParams = { number: "RN-24907", design: { endEarly: "failed" } };
    mount();
    expect(mockPresent).toHaveBeenCalledTimes(1);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("does nothing unseeded", () => {
    mockParams = { number: "RN-24907" };
    mount();
    expect(mockPresent).not.toHaveBeenCalled();
  });

  it("does nothing outside __DEV__", () => {
    g.__DEV__ = false;
    mockParams = { number: "RN-24907", design: { endEarly: true } };
    mount();
    expect(mockPresent).not.toHaveBeenCalled();
  });
});
