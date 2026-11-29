import { afterEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { ScrollView } from "react-native";
// @ts-ignore: no type package for it (it comes with jest-expo); the test only needs create and act.
import TestRenderer, { act } from "react-test-renderer";

// ReviewAndBook under the ENG-430 design seed: `design.ticked` ticks the box for the quote's terms, as a tap would, and
// `design.scrollY` scrolls the body for the long frames' crops. Each seeded case is paired with the unseeded one and with
// `__DEV__` false, which must both leave the box empty and the body unscrolled. Book now is never pressed.
let mockParams: any;
const mockQuote = {
  product: "bluetooth-speaker-skyhire",
  first_day: "2026-10-24",
  last_day: "2026-10-26",
  days: 3,
  delivery_mode: "pickup",
  rate: "550.00",
  rent: "1650.00",
  delivery: { status: "not_asked", fee: "0.00", distance_km: null, offer_pickup: true },
  fee_shown: "59.00",
  fee_charged: "0.00",
  total: "1650.00",
  pay_now: "99.00",
  pay_after_accept: "1551.00",
  rent_pay_minutes: 30,
  deposit: { amount: "3000.00", with_rent: false, due_on: "2026-10-24", refundable: true },
  units_free: 1,
  shop: { is_open: true, opens_at: null, book_for_morning: false, hours_first_day: null },
  id_check: { needed: "none", passed: null },
  terms: { version: "2026-10", url: "https://example.test/terms", accepted: false },
  can_book: true,
  blockers: [] as string[],
};
const mockBookNow = jest.fn();
let mockKyc: any;

jest.mock("@/backend/bookings", () => ({
  bookNow: (...args: unknown[]) => mockBookNow(...args),
  bookingQueryKey: (n: string) => ["booking", n],
  useQuote: () => ({ data: mockQuote, isFetching: false, isError: false, refetch: jest.fn() }),
}));
jest.mock("@/backend/business", () => ({ useBuyerGstin: () => ({ data: null, isError: false, refetch: jest.fn() }) }));
jest.mock("@/backend/cart", () => ({ cartQueryKey: () => ["cart"] }));
jest.mock("@/backend/handover", () => ({ extendBooking: jest.fn() }));
jest.mock("@/backend/kyc", () => ({ useKycStatus: () => ({ data: mockKyc, isFetching: false }) }));
jest.mock("react-query", () => ({ useQueryClient: () => ({ invalidateQueries: jest.fn(), setQueryData: jest.fn() }) }));
jest.mock("@react-navigation/native", () => ({
  useRoute: () => ({ params: mockParams }),
  useFocusEffect: jest.fn(),
  StackActions: { pop: jest.fn() },
}));
jest.mock("@/lib/types", () => ({ useTypedNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }) }));
jest.mock("@/context/global-context", () => ({
  useGlobalContext: () => ({ authTokens: { access_token: "t" }, isAuthenticated: true, userDetails: { username: "u" } }),
}));
jest.mock("@/lib/events", () => ({ track: jest.fn(), trackLeftOut: jest.fn() }));
jest.mock("@/lib/attribution", () => ({ currentSource: jest.fn() }));
jest.mock("@/lib/uuid", () => ({ uuidv4: () => "attempt" }));
jest.mock("@/lib/toast", () => ({ toast: { info: jest.fn() } }));
jest.mock("@/lib/id-check", () => ({ startIdCheck: jest.fn() }));
jest.mock("@/lib/return-to", () => ({ rememberReturnTo: jest.fn() }));
jest.mock("@/lib/theme", () => {
  const { lightColors } = require("@/lib/design-tokens");
  return { useTheme: () => ({ color: lightColors, isDark: false }) };
});
jest.mock("react-native-heroicons/outline", () => ({ CheckBadgeIcon: () => null, IdentificationIcon: () => null }));
jest.mock("@/components/booking/card-lines", () => ({ LineRow: () => null, ShopHead: () => null }));
jest.mock("@/components/booking/parts", () => {
  const { View } = require("react-native");
  const Pass = ({ children }: any) => <View>{children}</View>;
  return {
    BookingLoadError: () => null,
    BookingLoading: () => null,
    BottomBar: Pass,
    MoneyLine: () => null,
    Notice: Pass,
    Panel: Pass,
    SummaryCard: () => null,
  };
});
jest.mock("@/components/core", () => {
  const { Text, View } = require("react-native");
  return {
    // Kept as a View with its props, so a case can read a button's variant and size.
    Button: (props: any) => <View testID="button" {...props} />,
    SectionHeader: () => null,
    SubpageHeader: () => null,
    Text: ({ children }: any) => <Text>{children}</Text>,
    NonScrollableContainer: ({ children }: any) => <View>{children}</View>,
  };
});
jest.mock("@/components/core/non-scrollable-container", () => {
  const { View } = require("react-native");
  return { NonScrollableContainer: ({ children }: any) => <View>{children}</View> };
});
jest.mock("@/components/core/switch", () => ({ AppSwitch: () => null }));
jest.mock("@/components/terms/owner-terms-tick", () => {
  const { View } = require("react-native");
  return { RentalTermsTick: (props: any) => <View testID="terms-tick" {...props} /> };
});

// eslint-disable-next-line import/first
import ReviewAndBookScreen from "../review-and-book";

let renderer: any;
const render = (design?: object) => {
  mockParams = {
    item: { name: "bluetooth-speaker-skyhire", title: "Bluetooth speaker", cover_image: null, shop_name: "SkyHire Rentals" },
    first_day: "2026-10-24",
    last_day: "2026-10-26",
    delivery_mode: "pickup",
    ...(design ? { design } : {}),
  };
  act(() => {
    renderer = TestRenderer.create(<ReviewAndBookScreen />);
  });
};
const g = globalThis as { __DEV__?: boolean };
afterEach(() => {
  act(() => renderer?.unmount());
  g.__DEV__ = true;
  mockKyc = undefined;
  mockQuote.blockers = [];
});
const tick = () => renderer.root.find((n: any) => n.props.testID === "terms-tick" && typeof n.type !== "string");
const scroll = () => renderer.root.findByType(ScrollView);

describe("ReviewAndBook design seed", () => {
  it("ticked: the box is ticked for the quote's terms", () => {
    render({ ticked: true });
    expect(tick().props.checked).toBe(true);
  });

  it("without a seed the box starts empty", () => {
    render();
    expect(tick().props.checked).toBe(false);
  });

  it("ignores the seed outside __DEV__", () => {
    g.__DEV__ = false;
    render({ ticked: true, scrollY: 560 });
    expect(tick().props.checked).toBe(false);
    expect(scroll().props.onContentSizeChange).toBeUndefined();
  });

  it("scrollY: scrolls the body to the offset on the next frame, after a size change and again after a layout", () => {
    const raf = jest.spyOn(global, "requestAnimationFrame").mockImplementation((cb: FrameRequestCallback) => {
      cb(0);
      return 0;
    });
    render({ ticked: true, scrollY: 560 });
    const view = scroll();
    act(() => view.props.onContentSizeChange(390, 1189));
    act(() => view.props.onLayout({ nativeEvent: { layout: { height: 622 } } }));
    expect(view.instance.scrollTo).toHaveBeenCalledTimes(2);
    expect(view.instance.scrollTo).toHaveBeenLastCalledWith({ y: 560, animated: false });
    raf.mockRestore();
  });

  it("without a seed the body is not scrolled", () => {
    render();
    expect(scroll().props.onContentSizeChange).toBeUndefined();
    expect(scroll().props.onLayout).toBeUndefined();
  });

  it("never books from a seed", () => {
    render({ ticked: true, scrollY: 560 });
    expect(mockBookNow).not.toHaveBeenCalled();
  });
});

// ENG-448 has no 2.1 frame; ENG-440 draws its card as 2089:27180's ID check card (the `nf:rab-dl` fixture's inputs).
describe("ReviewAndBook driving licence card", () => {
  it("asks for the licence in the ID check card's look once the ID check is in force", () => {
    mockQuote.blockers = ["driving_licence_needed"];
    mockKyc = { kyc_status: "verified", valid_until: "2099-01-01T00:00:00Z", driving_licence: null };
    render({ ticked: true });
    const words = renderer.root.findAll((n: any) => typeof n.props.children === "string").map((n: any) => n.props.children);
    expect(words).toContain("Verify your driving licence to book this vehicle");
    const button = renderer.root.find((n: any) => n.props.testID === "button" && n.props.children === "Verify driving licence");
    expect(button.props).toMatchObject({ variant: "outline", size: "compact" });
    // No ID check card asks first.
    expect(renderer.root.findAll((n: any) => n.props.testID === "button" && /ID/.test(String(n.props.children)))).toHaveLength(0);
  });
});
