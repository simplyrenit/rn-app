import { afterEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { Text } from "react-native";
// @ts-ignore: no type package for it (it comes with jest-expo); the test only needs create and act.
import TestRenderer, { act } from "react-test-renderer";

// The Rentals tab (ENG-431, 06 2089:30076 … 30544). The 06 fixture bodies run through the real card helpers, so the
// frames' words are checked without a device; the `design.list` seed (30215) is paired with the unseeded case and with
// __DEV__ false; signed out (30477, no device can be signed out under a design session) draws the Top bar over
// ProfilePreAuth.
let mockParams: any;
let mockAuth: any;
const mockPages: Record<string, any> = {};

jest.mock("@react-navigation/native", () => ({
  useRoute: () => ({ params: mockParams }),
  useFocusEffect: () => undefined,
}));
jest.mock("@/lib/types", () => ({ useTypedNavigation: () => ({ navigate: jest.fn() }) }));
jest.mock("@/context/global-context", () => ({ useGlobalContext: () => mockAuth }));
jest.mock("@/backend/bookings", () => ({
  useBookings: (open: boolean, shown: boolean) => ({
    data: shown ? { pages: [mockPages[open ? "open" : "past"]] } : undefined,
    isLoading: false,
    isIdle: !shown,
    isError: false,
    refetch: jest.fn(),
  }),
}));
jest.mock("@/screens/shop/home", () => ({ __esModule: true, default: ({ mine }: any) => mine }));
jest.mock("@/components/profile/pre-auth/profile-pre-auth", () => {
  const { Text: RNText } = require("react-native");
  return { __esModule: true, default: () => <RNText>ProfilePreAuth</RNText> };
});
jest.mock("@/components/shop/segments", () => {
  const { Text: RNText } = require("react-native");
  return {
    Segments: ({ options, value }: any) => options.map((o: any) => <RNText key={o.key}>{`${o.label}${o.key === value ? " (selected)" : ""}`}</RNText>),
  };
});
jest.mock("@/components/booking/parts", () => {
  const { Text: RNText, View } = require("react-native");
  return {
    Pill: ({ label }: any) => <RNText>{label}</RNText>,
    SummaryCard: ({ title, lines, right, footer }: any) => (
      <View>
        <RNText>{title}</RNText>
        {right}
        {lines.filter(Boolean).map((l: string) => (
          <RNText key={l}>{l}</RNText>
        ))}
        {footer}
      </View>
    ),
  };
});
jest.mock("@/components/core", () => {
  const { Text: RNText, View } = require("react-native");
  return {
    EmptyState: ({ title }: any) => <RNText>{title}</RNText>,
    NonScrollableContainer: ({ children }: any) => <View>{children}</View>,
    Skeleton: () => null,
    SubpageHeader: ({ title, variant }: any) => <RNText>{`${variant}: ${title}`}</RNText>,
    Text: ({ children }: any) => <RNText>{children}</RNText>,
  };
});
jest.mock("@/lib/theme", () => {
  const { lightColors } = require("@/lib/design-tokens");
  return { useTheme: () => ({ color: lightColors, isDark: false }) };
});

// eslint-disable-next-line import/first
import { ACTIVE, PAST, fixtures } from "@/dev/design-fixtures/06-rentals";
// eslint-disable-next-line import/first
import { bookingLabel, rentalNextLine, rentalSubLine, stagePill } from "@/lib/booking";
// eslint-disable-next-line import/first
import { basketNextLine, moreBadge } from "@/lib/booking-lines";
// eslint-disable-next-line import/first
import Rentals from "../rentals";

const card = (b: any) => ({
  title: b.product.title,
  pill: stagePill(b),
  sub: rentalSubLine(b),
  number: bookingLabel(b.number),
  next: basketNextLine(b) ?? rentalNextLine(b),
  more: moreBadge(b),
});

describe("06 Rentals fixtures through the card helpers", () => {
  it("30076 Active: the frame's four cards", () => {
    expect(ACTIVE.map(card)).toEqual([
      {
        title: "Bluetooth speaker",
        pill: { label: "Ready", tone: "success" },
        sub: "SkyHire Rentals · Sat 24 – Mon 26 Oct",
        number: "Booking RN-24831",
        next: "Collect Sat 24 Oct, 10:00\u00A0– 11:00\u00A0am",
        more: null,
      },
      {
        title: "Coffee machine",
        pill: { label: "Ready", tone: "success" },
        sub: "BrewBox Rentals · Sat 24 – Tue 27 Oct",
        number: "Booking RN-24852",
        next: "Renit courier partner brings it Sat 24 Oct, 10:00\u00A0– 11:00\u00A0am",
        more: null,
      },
      {
        title: "PS5 with FIFA + 1 more",
        pill: { label: "Accepted", tone: "success" },
        sub: "GameZone Rentals · Sat 31 Oct – Mon 2 Nov",
        number: "Booking RN-24907",
        next: "Pay ₹3,351 for 2 of 3 items by 5:20 pm",
        more: "+1",
      },
      {
        title: "Meta VR Glasses",
        pill: { label: "Asking the owner", tone: "warning" },
        sub: "PlayHub · Fri 6 – Sun 8 Nov",
        number: "Booking RN-24960",
        next: null,
        more: null,
      },
    ]);
  });

  it("30215 Past: neutral pills and no next line", () => {
    expect(PAST.map(card)).toEqual([
      {
        title: "Wilson Pro Staff 97 tennis racket",
        pill: { label: "Completed", tone: "neutral" },
        sub: "Ace Sports · Sat 10 – Sun 11 Oct",
        number: "Booking RN-24702",
        next: null,
        more: null,
      },
      { title: "Boxing Bag", pill: { label: "Cancelled", tone: "neutral" }, sub: "FitRent · Sat 3 – Mon 5 Oct", number: "Booking RN-24655", next: null, more: null },
      { title: "PS5 with FIFA", pill: { label: "Lapsed", tone: "neutral" }, sub: "GameZone Rentals · Fri 2 – Sun 4 Oct", number: "Booking RN-24610", next: null, more: null },
      { title: "Meta VR Glasses", pill: { label: "Not available", tone: "neutral" }, sub: "PlayHub · Sat 26 – Sun 27 Sep", number: "Booking RN-24533", next: null, more: null },
    ]);
  });

  it("no fixture can open a pay page", () => {
    for (const fixture of Object.values(fixtures)) {
      const page = fixture.responses["GET /api/bookings/"] as any;
      for (const b of page?.results ?? []) expect(b.pay_now?.payment ?? null).toBeNull();
      expect(JSON.stringify(fixture)).not.toContain("checkout_url");
    }
  });
});

let renderer: any;
const signedIn = { authTokens: { access_token: "x" }, isAuthenticated: true, userDetails: { username: "asha_mehta" } };
const render = (design?: object, auth: any = signedIn) => {
  mockAuth = auth;
  mockParams = design ? { design } : undefined;
  mockPages.open = (fixtures["2089:30076"].responses as any)["GET /api/bookings/"];
  mockPages.past = (fixtures["2089:30215"].responses as any)["GET /api/bookings/"];
  act(() => {
    renderer = TestRenderer.create(<Rentals />);
  });
  return renderer.root.findAllByType(Text).map((n: any) => n.props.children);
};
const g = globalThis as { __DEV__?: boolean };
afterEach(() => {
  act(() => renderer?.unmount());
  g.__DEV__ = true;
});

describe("Rentals tab", () => {
  it("the kit Top bar and the Active list by default", () => {
    const texts = render();
    expect(texts).toContain("tab-title: Rentals");
    expect(texts).toContain("Active (selected)");
    expect(texts).toContain("Bluetooth speaker");
  });

  it("design.list = past opens on Past (30215)", () => {
    const texts = render({ list: "past" });
    expect(texts).toContain("Past (selected)");
    expect(texts).toContain("Wilson Pro Staff 97 tennis racket");
  });

  it("ignores the seed outside __DEV__", () => {
    g.__DEV__ = false;
    const texts = render({ list: "past" });
    expect(texts).toContain("Active (selected)");
  });

  it("signed out: the Top bar over ProfilePreAuth (30477)", () => {
    const texts = render(undefined, { authTokens: null, isAuthenticated: false, userDetails: null });
    expect(texts).toEqual(["tab-title: Rentals", "ProfilePreAuth"]);
  });

  it("a merchant's embedded list keeps the body title (30544)", () => {
    const texts = render(undefined, { ...signedIn, userDetails: { username: "asha_mehta", account_type: "merchant" } });
    expect(texts).toContain("Rentals");
    expect(texts).not.toContain("tab-title: Rentals");
  });
});
