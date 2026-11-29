import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { Text } from "react-native";
// @ts-ignore: no type package for it (it comes with jest-expo); the test only needs create and act.
import TestRenderer, { act } from "react-test-renderer";

// ENG-432 G1: the Return screen on its design fixtures (07 2089:31299 … 31702, 2171:31090, 31194). The sticky bar per
// plan Decision 5 (first match wins), Finish in the body while the item is not recorded, the Rider row, the open or
// declined early ask, and the `design.codeError` seed: seeded, unseeded, and ignored when `__DEV__` is false.
let mockParams: any;
let mockBody: any;
let mockNow = new Date();

jest.mock("@/lib/theme", () => {
  const { lightColors } = require("@/lib/design-tokens");
  return { useTheme: () => ({ color: lightColors, isDark: false }) };
});
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }) }));
jest.mock("@react-navigation/native", () => ({ useRoute: () => ({ params: mockParams }), useIsFocused: () => false }));
jest.mock("@/lib/types", () => ({ useTypedNavigation: () => ({ navigate: jest.fn() }) }));
jest.mock("@/lib/haptics", () => ({ successFeedback: jest.fn() }));
jest.mock("react-query", () => ({
  useQueryClient: () => ({ getQueryData: () => undefined, setQueryData: jest.fn(), invalidateQueries: jest.fn() }),
}));
jest.mock("@/backend/bookings", () => ({
  bookingQueryKey: (n: string) => ["booking", n],
  useBooking: () => ({ data: mockBody, dataUpdatedAt: 0, isError: false, refetch: jest.fn() }),
}));
jest.mock("@/backend/handover", () => ({ returnItem: jest.fn() }));
jest.mock("@/components/booking/use-app-active", () => ({ useAppActive: () => false }));
jest.mock("@/components/booking/use-server-now", () => ({ useServerNow: () => mockNow }));
jest.mock("@/components/booking/get-help", () => ({ GetHelp: () => null }));
jest.mock("@/components/booking/items", () => ({ ItemList: () => null }));
jest.mock("@/components/capture/code", () => ({ CODE_LENGTH: 6, CodeInput: () => null }));
jest.mock("@/components/capture/moment-sets", () => {
  const { Text: RNText } = require("react-native");
  return { MomentSets: () => <RNText>MomentSets</RNText> };
});
// The record has its "open" button, as on every frame before it is recorded; `liftedAction` is the real rule's shape.
jest.mock("@/components/capture/record-card", () => {
  const { View } = require("react-native");
  return {
    RecordCardBody: ({ lift }: any) => <View testID={`card-lift-${Boolean(lift)}`} />,
    Records: () => null,
    useRecord: () => ({ state: "start", draft: null, open: jest.fn(), view: { button: { action: "open", label: "Record its condition" } } }),
    liftedAction: (record: any) =>
      record.view?.button?.action === "open" ? { label: record.view.button.label, onPress: record.open } : null,
  };
});
jest.mock("@/components/handover/parts", () => ({ useGuardedTap: () => ({ running: null, run: jest.fn() }) }));
jest.mock("@/components/handover/rider-row", () => {
  const { Text: RNText } = require("react-native");
  return { RiderRow: ({ rider, caption }: any) => (rider?.name ? <RNText>{`${rider.name} | ${caption}`}</RNText> : null) };
});
jest.mock("@/components/booking/parts", () => {
  const { View, Text: RNText } = require("react-native");
  return {
    BookingLoadError: () => null,
    BookingLoading: () => null,
    TextButton: ({ label }: any) => <RNText>{label}</RNText>,
    Notice: ({ tone, title, children }: any) => (
      <View testID={`notice-${tone ?? "info"}`}>
        {title ? <RNText>{title}</RNText> : null}
        <RNText>{children}</RNText>
      </View>
    ),
  };
});
jest.mock("@/components/core/non-scrollable-container", () => {
  const { View } = require("react-native");
  return { NonScrollableContainer: ({ children }: any) => <View>{children}</View> };
});
jest.mock("@/components/core", () => {
  const { View, Text: RNText } = require("react-native");
  return {
    SubpageHeader: () => null,
    Text: ({ children }: any) => <RNText>{children}</RNText>,
    Button: ({ children, variant, size }: any) => <RNText testID={`button-${variant ?? "primary"}-${size ?? "default"}`}>{children}</RNText>,
    ListRow: ({ label }: any) => <RNText>{label}</RNText>,
    BottomBar: ({ primary }: any) => (
      <View testID="bar">
        <RNText testID="primary" {...primary}>
          {primary.label}
        </RNText>
      </View>
    ),
  };
});
jest.mock("react-native-heroicons/solid", () => ({ CheckIcon: () => null }));

// eslint-disable-next-line import/first
import { fixtures } from "@/dev/design-fixtures/07-return";
// eslint-disable-next-line import/first
import ReturnScreen from "../return";

const g = globalThis as { __DEV__?: boolean };
let renderer: any;
const render = (id: string, params?: object) => {
  const fixture = fixtures[id];
  mockParams = params ?? fixture.params;
  mockBody = fixture.responses["GET /api/bookings/RN-24831/"];
  mockNow = new Date(mockBody.server_time);
  act(() => {
    renderer = TestRenderer.create(<ReturnScreen />);
  });
  return renderer.root.findAllByType(Text).map((n: any) => n.props.children);
};
const bar = () => renderer.root.findAll((n: any) => n.props.testID === "primary" && typeof n.type !== "string")[0]?.props;
const byTestId = (id: string) => renderer.root.findAll((n: any) => n.props.testID === id && typeof n.type === "string");

beforeEach(() => {
  g.__DEV__ = true;
});
afterEach(() => {
  act(() => renderer?.unmount());
  g.__DEV__ = true;
});

describe("ReturnScreen, in person", () => {
  it("2089:31299: the code is typed before the record, so Record its condition is lifted to the bar and Finish stays in the body", () => {
    const texts = render("2089:31299");
    expect(texts).toContain("Return the Bluetooth speaker");
    expect(texts).toContain("RN-24831 · SkyHire Rentals");
    expect(texts).toEqual(expect.arrayContaining(["Record its condition again", "The shop checks it against the handover", "Type the shop's code"]));
    expect(bar()).toMatchObject({ label: "Record its condition" });
    // Only the screen's own record lifts; the shop's (`theirRecord`) keeps its button.
    expect(byTestId("card-lift-true")).toHaveLength(1);
    expect(byTestId("button-primary-default").map((n: any) => n.props.children)).toEqual(["Finish the return"]);
    expect(texts).toContain("The shop isn't here?");
    expect(texts).not.toContain("MomentSets");
  });

  it("2089:31397: recorded, so Finish moves to the bar (off until six digits) and the seeded code error shows", () => {
    const texts = render("2089:31397");
    expect(bar()).toMatchObject({ label: "Finish the return", disabled: true });
    expect(byTestId("card-lift-true")).toHaveLength(0);
    expect(byTestId("button-primary-default")).toHaveLength(0);
    expect(texts).toContain("That code is not right. 2 tries left.");
    expect(texts).toContain("MomentSets");
  });

  it("unseeded, and outside __DEV__, there is no code error", () => {
    expect(render("2089:31397", { number: "RN-24831" })).not.toContain("That code is not right. 2 tries left.");
    act(() => renderer.unmount());
    g.__DEV__ = false;
    expect(render("2089:31397")).not.toContain("That code is not right. 2 tries left.");
  });

  it("2089:31702: returned, Open the booking is the bar and What happens next is drawn", () => {
    const texts = render("2089:31702");
    expect(texts).toContain("Bluetooth speaker returned");
    expect(bar()).toMatchObject({ label: "Open the booking" });
    expect(texts).toContain("What happens next");
    expect(texts).toContain("Returned Mon 26 Oct, 5:40 pm.");
    expect(texts).not.toContain("The shop isn't here?");
  });
});

describe("ReturnScreen, by courier", () => {
  it("2089:31511: no window yet, Pick a return window is the bar's filled primary", () => {
    const texts = render("2089:31511");
    expect(texts).toContain("RN-24831 · Renit courier partner");
    expect(texts).toEqual(expect.arrayContaining(["Pick a return window", "Rider booked", "Picked up", "Back at the shop", "Received by the shop"]));
    expect(texts).not.toContain("Packed and sealed");
    expect(bar()).toMatchObject({ label: "Pick a return window" });
    expect(bar().variant).toBeUndefined();
    // The courier card keeps its own button (the bar carries the window).
    expect(byTestId("card-lift-true")).toHaveLength(0);
  });

  it("2089:31607: window set, no bar; the Rider row and the compact outline Change button are in the body", () => {
    const texts = render("2089:31607");
    expect(bar()).toBeUndefined();
    expect(texts).toContain("Ravi K. | The rider's own phone: +91 98450 11223");
    expect(byTestId("button-outline-compact").map((n: any) => n.props.children)).toEqual(["Change the return window"]);
    expect(texts).toContain("9:10 am · Mon 26 Oct, 4:00 – 5:00 pm");
  });

  it("2171:31090: the open ask is the brand notice, and the last-day pick is the bar's outline primary", () => {
    const texts = render("2171:31090");
    expect(texts).toContain("Waiting for the shop");
    expect(byTestId("notice-brand")).toHaveLength(1);
    expect(bar()).toMatchObject({ label: "Pick a last-day window instead", variant: "outline" });
  });

  it("2171:31194: a declined ask is the warning notice, and the bar asks for a window", () => {
    const texts = render("2171:31194");
    expect(texts).toContain("The shop can't take it back early");
    expect(texts).toContain("Your return stays on Mon 9 Nov. Pick a window for that day.");
    expect(byTestId("notice-warning")).toHaveLength(1);
    expect(bar()).toMatchObject({ label: "Pick a return window" });
  });
});
