import { afterEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { Text } from "react-native";
// @ts-ignore: no type package for it (it comes with jest-expo); the test only needs create and act.
import TestRenderer, { act } from "react-test-renderer";

// ENG-432 G3: Rent due / Notice due as 07 2089:29373, 29436, 29499 and 29562 draw them, from their design fixtures.
// The pay itself is never pressed.
let mockBooking: any;
let mockHelpLayout: string | undefined;
jest.mock("@/backend/bookings", () => ({
  payPeriod: jest.fn(),
  useBooking: () => ({ data: mockBooking, dataUpdatedAt: Date.now(), refetch: jest.fn(async () => ({ data: mockBooking })) }),
}));
jest.mock("@/components/booking/get-help", () => ({
  GetHelp: ({ layout }: any) => {
    mockHelpLayout = layout;
    return null;
  },
}));
jest.mock("@/components/booking/parts", () => {
  const { Text: T, View } = require("react-native");
  return {
    BookingLoadError: () => null,
    BookingLoading: () => null,
    BottomBar: ({ children }: any) => <View>{children}</View>,
    Notice: ({ children }: any) => <T>{children}</T>,
  };
});
jest.mock("@/components/booking/use-app-active", () => ({ useAppActive: () => true }));
jest.mock("@/components/booking/use-pay", () => ({ usePay: () => ({ phase: "idle", pay: jest.fn() }) }));
jest.mock("@/components/booking/use-server-now", () => ({ useServerNow: (iso: string) => new Date(iso) }));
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
jest.mock("@/lib/theme", () => {
  const { lightColors } = require("@/lib/design-tokens");
  return { useTheme: () => ({ color: lightColors, isDark: false }) };
});
jest.mock("@/lib/toast", () => ({ toast: { error: jest.fn() } }));
jest.mock("@/lib/types", () => ({ useTypedNavigation: () => ({ navigate: jest.fn() }) }));
jest.mock("react-query", () => ({ useQueryClient: () => ({ invalidateQueries: jest.fn() }) }));
let mockParams: any;
jest.mock("@react-navigation/native", () => ({ useRoute: () => ({ params: mockParams }), useIsFocused: () => true }));

// eslint-disable-next-line import/first
import { fixtures } from "@/dev/design-fixtures/07-monthly";
// eslint-disable-next-line import/first
import PayPeriodScreen from "../pay-period";

let renderer: any;
const open = (id: string) => {
  const fixture = fixtures[id];
  mockParams = fixture.params;
  mockBooking = (fixture.responses as Record<string, unknown>)["GET /api/bookings/RN-24907/"];
  act(() => {
    renderer = TestRenderer.create(<PayPeriodScreen />);
  });
};
const texts = () => renderer.root.findAllByType(Text).map((n: any) => n.props.children);
afterEach(() => {
  act(() => renderer?.unmount());
  mockHelpLayout = undefined;
});

describe("PayPeriodScreen", () => {
  it("29373 rent due", () => {
    open("2089:29373");
    expect(texts()).toEqual(
      expect.arrayContaining([
        "Rent due",
        "LG 190 L refrigerator · RN-24907",
        "₹1,800",
        "Month 3 of 6 · 25 Nov – 24 Dec",
        "Pay by Wed 25 Nov, 11:59 pm",
        "Sent Sun 22 Nov by WhatsApp and here",
        "Paying keeps your rental going. The shop gets this month's rent the morning it starts.",
        "Pay ₹1,800",
      ])
    );
    // Kit List row, not a Panel row.
    expect(mockHelpLayout).toBe("list");
  });

  it("29436 rent overdue", () => {
    open("2089:29436");
    expect(texts()).toContain("Was due Wed 25 Nov · pay by the end of Sat 28 Nov");
  });

  it("29499 notice due", () => {
    open("2089:29499");
    expect(texts()).toEqual(
      expect.arrayContaining([
        "Notice due",
        "Notice · return on Thu 5 Nov",
        "Pay by Thu 5 Nov, 11:59 pm",
        "Sent Fri 30 Oct by WhatsApp and here",
        "Paying ends the rental on the return day. The shop gets the notice month.",
        "Not paid by the return day? It comes out of your deposit.",
      ])
    );
  });

  it("29562 paid", () => {
    open("2089:29562");
    expect(texts()).toEqual(expect.arrayContaining(["Month 3 paid", "Paid Tue 24 Nov.", "Open the booking"]));
  });
});
