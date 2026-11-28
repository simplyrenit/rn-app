import { afterEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { Text } from "react-native";
// @ts-ignore: no type package for it (it comes with jest-expo); the test only needs create and act.
import TestRenderer, { act } from "react-test-renderer";

// PayBookingAmount under the ENG-430 design seed (05 2089:32441): `design.phase` draws a payment still waiting for the
// bank, in words only. `usePay` stays idle and its `pay` (the one way to a pay page) is never called. Each seeded case
// is paired with the unseeded one and with `__DEV__` false.
let mockParams: any;
const mockPay = jest.fn();

jest.mock("@/components/booking/use-pay", () => ({ usePay: () => ({ phase: "idle", pay: mockPay }) }));
jest.mock("@/components/booking/use-server-now", () => ({ useServerNow: () => new Date("2026-10-22T11:20:00Z") }));
jest.mock("@react-navigation/native", () => ({ useRoute: () => ({ params: mockParams }) }));
jest.mock("@/lib/types", () => ({ useTypedNavigation: () => ({ navigate: jest.fn(), setParams: jest.fn() }) }));
jest.mock("@/lib/toast", () => ({ toast: { info: jest.fn(), error: jest.fn() } }));
jest.mock("@/components/booking/get-help", () => ({ GetHelp: () => null }));
jest.mock("@/components/booking/card-lines", () => ({ LineRow: () => null }));
jest.mock("@/components/booking/parts", () => {
  const { View } = require("react-native");
  const Pass = ({ children }: any) => <View>{children}</View>;
  return { BottomBar: Pass, MoneyLine: () => null, Notice: Pass, Panel: Pass, SummaryCard: () => null, TextButton: () => null };
});
jest.mock("@/components/core", () => {
  const { Text: RNText } = require("react-native");
  return {
    Button: ({ children }: any) => <RNText>{children}</RNText>,
    Text: ({ children }: any) => <RNText>{children}</RNText>,
  };
});

// eslint-disable-next-line import/first
import { fixtures } from "@/dev/design-fixtures/05-booking";
// eslint-disable-next-line import/first
import { PayBookingAmount } from "../pay-booking-amount";

const booking = fixtures["2089:24809"].responses["GET /api/bookings/RN-24831/"] as any;
const PENDING = "We are still waiting for your bank. We will tell you as soon as it is through.";

let renderer: any;
const render = (design?: object) => {
  mockParams = { number: "RN-24831", ...(design ? { design } : {}) };
  act(() => {
    renderer = TestRenderer.create(
      <PayBookingAmount booking={booking} receivedAt={0} autoStart={false} refresh={async () => booking} />
    );
  });
  return renderer.root.findAllByType(Text).map((n: any) => n.props.children);
};
const g = globalThis as { __DEV__?: boolean };
afterEach(() => {
  act(() => renderer?.unmount());
  g.__DEV__ = true;
  mockPay.mockClear();
});

describe("PayBookingAmount design seed", () => {
  it("phase pending: the bank note in the body and the button to open the page again", () => {
    const texts = render({ phase: "pending" });
    expect(texts).toContain(PENDING);
    expect(texts).toContain("Open the pay page again");
  });

  it("without a seed it asks for the ₹99", () => {
    const texts = render();
    expect(texts).not.toContain(PENDING);
    expect(texts).toContain("Pay ₹99");
  });

  it("ignores the seed outside __DEV__", () => {
    g.__DEV__ = false;
    const texts = render({ phase: "pending" });
    expect(texts).not.toContain(PENDING);
    expect(texts).toContain("Pay ₹99");
  });

  it("never starts a payment from a seed", () => {
    render({ phase: "pending" });
    expect(mockPay).not.toHaveBeenCalled();
  });
});
