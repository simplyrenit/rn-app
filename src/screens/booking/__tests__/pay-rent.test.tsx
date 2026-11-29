import { afterEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { Text } from "react-native";
// @ts-ignore: no type package for it (it comes with jest-expo); the test only needs create and act.
import TestRenderer, { act } from "react-test-renderer";

// PayRent under the ENG-431 design seed (06 2089:33096, 33177): `design.still` holds "now" at the booking's
// `server_time`, so the countdown reads the frame's "28:46 left"; without it (or outside __DEV__) the ticking clock is
// used. The frames' words come from the 06 fixture bodies through the real copy. `usePay`'s `pay` is never called.
let mockParams: any;
const mockPay = jest.fn();
// The ticking clock, 8m46s later than the fixture's server time: "20:00 left" when it is the one used.
const mockTicking = new Date("2026-10-22T11:30:00Z");

jest.mock("@/components/booking/use-pay", () => ({ usePay: () => ({ phase: "idle", pay: mockPay }) }));
jest.mock("@/components/booking/use-server-now", () => ({ useServerNow: () => mockTicking }));
jest.mock("@/components/booking/use-read-at", () => ({ useReadAt: () => undefined }));
jest.mock("@/components/booking/push-notice", () => ({ PushNotice: () => null }));
jest.mock("@/components/booking/cancel-sheet", () => ({ CancelSheet: () => null }));
jest.mock("@/components/booking/get-help", () => ({ GetHelp: () => null }));
jest.mock("@/components/booking/items", () => ({ ShopAnswer: () => null }));
jest.mock("@react-navigation/native", () => ({ useRoute: () => ({ params: mockParams }) }));
jest.mock("@/lib/types", () => ({ useTypedNavigation: () => ({ navigate: jest.fn() }) }));
jest.mock("@/lib/toast", () => ({ toast: { info: jest.fn(), error: jest.fn() } }));
jest.mock("@/backend/bookings", () => ({ bookingQueryKey: (n: string) => ["booking", n], payRent: jest.fn() }));
jest.mock("react-query", () => ({ useQueryClient: () => ({ setQueryData: jest.fn() }) }));
jest.mock("@/lib/theme", () => {
  const { lightColors } = require("@/lib/design-tokens");
  return { useTheme: () => ({ color: lightColors, isDark: false }) };
});
jest.mock("@/components/booking/parts", () => {
  const { Text: RNText, View } = require("react-native");
  return {
    BottomBar: ({ children, smallPrint }: any) => (
      <View>
        <RNText>{smallPrint}</RNText>
        {children}
      </View>
    ),
    MoneyLine: ({ label, amount, struck }: any) => <RNText>{[label, struck, amount].filter(Boolean).join(" ")}</RNText>,
    Notice: ({ children }: any) => <RNText>{children}</RNText>,
    Panel: ({ children }: any) => <View>{children}</View>,
    TextButton: ({ label }: any) => <RNText>{label}</RNText>,
  };
});
jest.mock("@/components/core", () => {
  const { Text: RNText } = require("react-native");
  return {
    Button: ({ children }: any) => <RNText>{children}</RNText>,
    Text: ({ children }: any) => <RNText>{children}</RNText>,
  };
});

// eslint-disable-next-line import/first
import { fixtures } from "@/dev/design-fixtures/06-booking";
// eslint-disable-next-line import/first
import { PayRent } from "../pay-rent";

const body = (id: string, number: string) => fixtures[id].responses[`GET /api/bookings/${number}/`] as any;
const single = body("2089:33096", "RN-24831");
const basket = body("2089:33177", "RN-24907");

let renderer: any;
const render = (booking: any, design?: object) => {
  mockParams = { number: booking.number, ...(design ? { design } : {}) };
  act(() => {
    renderer = TestRenderer.create(<PayRent booking={booking} receivedAt={0} watching={false} refresh={async () => booking} />);
  });
  return renderer.root.findAllByType(Text).map((n: any) => n.props.children);
};
const g = globalThis as { __DEV__?: boolean };
afterEach(() => {
  act(() => renderer?.unmount());
  g.__DEV__ = true;
});

describe("PayRent design seed", () => {
  it("still: the countdown at the server's time (28:46 left)", () => {
    expect(render(single, { still: true })).toContain("28:46 left");
  });

  it("without the seed it uses the ticking clock", () => {
    const texts = render(single);
    expect(texts).toContain("20:00 left");
    expect(texts).not.toContain("28:46 left");
  });

  it("ignores the seed outside __DEV__", () => {
    g.__DEV__ = false;
    expect(render(single, { still: true })).toContain("20:00 left");
  });

  it("never starts a payment from a seed", () => {
    render(single, { still: true });
    expect(mockPay).not.toHaveBeenCalled();
  });
});

describe("PayRent copy from the 06 fixtures", () => {
  it("33096: one item accepted", () => {
    expect(render(single, { still: true })).toEqual(
      expect.arrayContaining([
        "SkyHire Rentals accepted",
        "Pay ₹1,551 by 5:20 pm to confirm your booking.",
        "Rent ₹1,650",
        "Already paid ₹99",
        "To pay now ₹1,551",
        "Deposit ₹3,000, refundable, due Fri 23 Oct.",
        "If it isn't paid in time, the booking lapses and Renit keeps the ₹99.",
        "Pay ₹1,551",
        "Cancel booking",
      ])
    );
  });

  it("33177: 2 of 3 accepted, the rent struck to the smaller sum", () => {
    const texts = render(basket, { still: true });
    expect(texts).toEqual(
      expect.arrayContaining([
        "GameZone Rentals can do 2 of 3 items",
        "The Meta VR Glasses is not available. Pay ₹3,351 by 5:20 pm for the other 2, or cancel and get your ₹99 back.",
        "28:46 left",
        "Rent (2 items) ₹4,800 ₹3,450",
        "Already paid ₹99",
        "To pay now ₹3,351",
        "If you don't pay by 5:20 pm, the request ends and your ₹99 comes back.",
        "Pay ₹3,351 for 2 items",
        "Cancel · ₹99 back",
      ])
    );
    // The code adds the deposit's make-up, which the frame leaves out (the code's words stay).
    expect(texts).toContain("Deposit ₹8,000, refundable, due Fri 30 Oct. Made of: PS5 with FIFA ₹5,000 · Bluetooth speaker ₹3,000.");
  });
});
