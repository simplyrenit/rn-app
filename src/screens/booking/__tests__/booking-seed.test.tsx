import { afterEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { Text } from "react-native";
// @ts-ignore: no type package for it (it comes with jest-expo); the test only needs create and act.
import TestRenderer, { act } from "react-test-renderer";

// The booking shell's ENG-431 seed (06 2089:33060): `design.loadError` draws BookingLoadError as a failed (503) read
// would, over a booking that did load. Paired with the unseeded case and __DEV__ false. Also 33282's words through the
// real helpers (banner, summary lines, timeline, payments), from the 06 fixture body.
let mockParams: any;
let mockBooking: any;

jest.mock("@react-navigation/native", () => ({
  useRoute: () => ({ params: mockParams }),
  useIsFocused: () => false,
}));
jest.mock("@/components/booking/use-app-active", () => ({ useAppActive: () => false }));
jest.mock("@/components/booking/use-read-at", () => ({ useReadAt: () => undefined }));
jest.mock("@/backend/bookings", () => ({
  useBooking: () => ({ data: mockBooking, isError: false, error: null, refetch: jest.fn(), dataUpdatedAt: 0 }),
}));
jest.mock("@/components/booking/parts", () => {
  const { Text: RNText } = require("react-native");
  const { apiError } = require("@/lib/api-error");
  return {
    BookingLoading: () => <RNText>Loading</RNText>,
    BookingLoadError: ({ error }: any) => <RNText>{`LoadError ${apiError(error)?.status}`}</RNText>,
  };
});
jest.mock("@/components/core", () => {
  const { Text: RNText } = require("react-native");
  return { SubpageHeader: ({ title }: any) => <RNText>{title}</RNText> };
});
jest.mock("@/components/core/non-scrollable-container", () => {
  const { View } = require("react-native");
  return { NonScrollableContainer: ({ children }: any) => <View>{children}</View> };
});
jest.mock("../booking-details", () => {
  const { Text: RNText } = require("react-native");
  return { BookingDetails: () => <RNText>BookingDetails</RNText> };
});
jest.mock("../confirming", () => {
  const { Text: RNText } = require("react-native");
  return { Confirming: () => <RNText>Confirming</RNText> };
});
jest.mock("../courier-day-of", () => ({ CourierDayOf: () => null }));
jest.mock("../day-of", () => ({ DayOf: () => null }));
jest.mock("../outcome", () => ({ Outcome: () => null }));
jest.mock("../pay-booking-amount", () => ({ PayBookingAmount: () => null }));
jest.mock("../pay-rent", () => ({ PayRent: () => null }));
jest.mock("../rental-active", () => ({ RentalActive: () => null }));

// eslint-disable-next-line import/first
import { fixtures } from "@/dev/design-fixtures/06-booking";
// eslint-disable-next-line import/first
import { bookingBanner, bookingHow, datesLine, money, paymentRows, timelineRows } from "@/lib/booking";
// eslint-disable-next-line import/first
import BookingScreen from "../booking";

const READ = "GET /api/bookings/RN-24831/";

let renderer: any;
const render = (id: string) => {
  const fixture = fixtures[id];
  mockParams = fixture.params;
  mockBooking = fixture.responses[READ];
  act(() => {
    renderer = TestRenderer.create(<BookingScreen />);
  });
  return renderer.root.findAllByType(Text).map((n: any) => n.props.children);
};
const g = globalThis as { __DEV__?: boolean };
afterEach(() => {
  act(() => renderer?.unmount());
  g.__DEV__ = true;
});

describe("Booking design seed (33060)", () => {
  it("loadError: the load error as a 503, over a booking that loaded", () => {
    expect(render("2089:33060")).toEqual(["Booking RN-24831", "LoadError 503"]);
  });

  it("without the seed the booking draws", () => {
    expect(render("2089:32884")).toEqual(["Booking RN-24831", "Confirming"]);
  });

  it("ignores the seed outside __DEV__", () => {
    g.__DEV__ = false;
    expect(render("2089:33060")).toEqual(["Booking RN-24831", "Confirming"]);
  });
});

describe("33282 through the booking screen's helpers", () => {
  const b = fixtures["2089:33282"].responses[READ] as any;
  const now = new Date(b.server_time);

  it("banner and summary", () => {
    expect(bookingBanner(b)).toMatchObject({ tone: "success", title: "Ready for handover", sub: "Collect Sat 24 Oct, 10:00\u00A0– 11:00\u00A0am" });
    expect([datesLine(b), `${bookingHow(b)} · rent ${money(b.money.rent)}`]).toEqual([
      // The code names the year; the frame does not (the code's words stay, text note).
      "Sat 24 – Mon 26 Oct 2026 · 3 days",
      "Self pickup · rent ₹1,650",
    ]);
  });

  it("timeline: three done, Collect it next (the code's day only), Return by", () => {
    expect(timelineRows(b, now)).toEqual([
      { label: "Booked", when: "Thu 22 Oct, 4:50 pm", state: "done" },
      { label: "Rent paid", when: "Thu 22 Oct, 5:02 pm", state: "done" },
      { label: "Deposit paid", when: "Fri 23 Oct, 6:10 pm", state: "done" },
      { label: "Collect it", when: "Sat 24 Oct", state: "next" },
      { label: "Return by", when: "Mon 26 Oct, 8:00 pm", state: "todo" },
    ]);
  });

  it("payments: three paid by UPI", () => {
    expect(paymentRows(b, now).map(({ title, sub, status, tone }) => ({ title, sub, status, tone }))).toEqual([
      { title: "₹99", sub: "Book now · Thu 22 Oct, 4:50 pm", status: "Paid · UPI", tone: "success" },
      { title: "₹1,551", sub: "After the owner accepted · Thu 22 Oct, 5:02 pm", status: "Paid · UPI", tone: "success" },
      { title: "₹3,000", sub: "Deposit · refundable · Fri 23 Oct, 6:10 pm", status: "Paid · UPI", tone: "success" },
    ]);
  });
});
