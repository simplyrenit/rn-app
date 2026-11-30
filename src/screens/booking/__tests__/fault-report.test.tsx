import { afterEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
// @ts-ignore: no type package for it (it comes with jest-expo); the test only needs create and act.
import TestRenderer, { act } from "react-test-renderer";

// BookingFault under the ENG-432 design seed (07 2089:21997, 33643, 34057): `design.statement` / `design.photos` start
// the form filled, `design.confirm` presents the confirm sheet once it is measured, and all of it is ignored outside
// __DEV__. Send is never pressed, so nothing is uploaded or reported.
let mockParams: any;
let mockBooking: any;
const mockPresent = jest.fn();
const mockReport = jest.fn();

jest.mock("@/backend/bookings", () => ({
  bookingQueryKey: (n: string) => ["booking", n],
  fetchBooking: jest.fn(),
  useBooking: () => ({ data: mockBooking, isError: false, refetch: jest.fn(), dataUpdatedAt: 0 }),
}));
jest.mock("@/backend/claims", () => ({ findMyReport: jest.fn(), reportFault: (...a: unknown[]) => mockReport(...a) }));
jest.mock("@/components/booking/use-server-now", () => ({ useServerNow: (at: string) => new Date(at) }));
jest.mock("react-query", () => ({ useQueryClient: () => ({ setQueryData: jest.fn(), invalidateQueries: jest.fn() }) }));
jest.mock("@react-navigation/native", () => ({
  useRoute: () => ({ params: mockParams }),
  StackActions: { replace: jest.fn() },
}));
jest.mock("@/lib/types", () => ({ useTypedNavigation: () => ({ goBack: jest.fn(), dispatch: jest.fn() }) }));
jest.mock("@/lib/toast", () => ({ toast: { success: jest.fn() } }));
jest.mock("@/lib/use-keyboard-inset", () => ({ useKeyboardInset: () => 0 }));
jest.mock("@/lib/evidence", () => ({ failedPhotosText: jest.fn(), forgetAddresses: jest.fn(), refusedFiles: jest.fn(), urlsOf: jest.fn() }));
jest.mock("@/lib/theme", () => {
  const { lightColors } = require("@/lib/design-tokens");
  return { useTheme: () => ({ color: lightColors, isDark: false }) };
});
jest.mock("react-native-heroicons/outline", () => ({ CheckIcon: () => null }));
jest.mock("@/components/booking/collect-items", () => ({ ChoiceRow: () => null }));
jest.mock("@/components/booking/get-help", () => {
  const { View } = require("react-native");
  return { GetHelp: (props: any) => <View testID="get-help" {...props} /> };
});
jest.mock("@/components/booking/parts", () => {
  const { Text, View } = require("react-native");
  return {
    BookingLoadError: () => null,
    BookingLoading: () => null,
    Notice: (props: any) => <Text testID={`notice-${props.tone}`}>{props.children}</Text>,
    Thumb: (props: any) => <View testID="thumb" {...props} />,
  };
});
jest.mock("@/components/handover/parts", () => ({ useGuardedTap: () => ({ running: null, run: jest.fn() }) }));
jest.mock("@/components/handover/photo-row", () => {
  const { View } = require("react-native");
  return { PhotoRow: (props: any) => <View testID="photos" {...props} />, discardEvidence: jest.fn(), uploadPhotos: jest.fn() };
});
jest.mock("@/components/core", () => {
  const { Text, TextInput, View } = require("react-native");
  return {
    Button: ({ children, ...props }: any) => <View testID="button" {...props}>{children}</View>,
    SectionHeader: (props: any) => <Text testID="section">{props.title}</Text>,
    SubpageHeader: () => null,
    Text: ({ children, ...props }: any) => <Text {...props}>{children}</Text>,
    TextField: (props: any) => <TextInput testID="statement" {...props} />,
  };
});
jest.mock("@/components/core/bottom-bar", () => {
  const { Text, View } = require("react-native");
  return {
    BottomBar: (props: any) => <View testID="bar" {...props} />,
    // The kit's one OutlineLabel (ENG-440-B B5); its look is covered in eng440b-kit-g1.
    OutlineLabel: ({ label, tone }: any) => <Text testID={`outline-label:${tone ?? "none"}`}>{label}</Text>,
  };
});
jest.mock("@/components/core/confirm-sheet", () => {
  const R = require("react");
  const { View } = require("react-native");
  return {
    ConfirmSheet: R.forwardRef((props: any, ref: any) => {
      R.useImperativeHandle(ref, () => ({ present: mockPresent, dismiss: jest.fn() }));
      // The real sheet calls onReady once its lines are measured; here, on mount.
      R.useEffect(() => props.onReady?.(278), []);
      return <View testID="confirm" {...props} />;
    }),
  };
});
jest.mock("@/components/core/non-scrollable-container", () => {
  const { View } = require("react-native");
  return { NonScrollableContainer: ({ children }: any) => <View>{children}</View> };
});

// eslint-disable-next-line import/first
import FaultReportScreen from "../fault-report";

const single = {
  number: "RN-24831",
  stage: "out",
  delivered_by: "shop",
  delivery_mode: "pickup",
  product: { title: "Bluetooth speaker", cover_image: null },
  shop: { name: "SkyHire Rentals" },
  money: { booking_amount: "99.00", rate: "550.00" },
  can: ["report_fault", "get_help"],
  claim_open: false,
  claims: [],
  report_fault_until: "2026-10-25T05:12:00Z",
  server_time: "2026-10-25T03:30:00Z",
};
const SEED = { statement: "It won't switch on.", photos: ["file:///speaker.png", "file:///speaker.png"], confirm: true };

let renderer: any;
const render = (design?: object, body: any = single) => {
  mockBooking = body;
  mockParams = { number: body.number, ...(design ? { design } : {}) };
  act(() => {
    renderer = TestRenderer.create(<FaultReportScreen />);
  });
};
const g = globalThis as { __DEV__?: boolean };
afterEach(() => {
  act(() => renderer?.unmount());
  g.__DEV__ = true;
  mockPresent.mockClear();
});
const byId = (id: string) => renderer.root.findAll((n: any) => n.props.testID === id && typeof n.type !== "string");
const texts = () => renderer.root.findAll((n: any) => n.type === "Text").map((n: any) => [].concat(n.props.children).join(""));

describe("BookingFault", () => {
  it("draws the 110 statement box, the hold line and the deadline in the body, and the Secondary+Primary bar", () => {
    render();
    const statement = byId("statement")[0];
    expect(statement.props.style).toMatchObject({ minHeight: 110, paddingTop: 12, paddingBottom: 12, lineHeight: 24 });
    expect(statement.props.value).toBe("");
    expect(texts()).toContain("Say what does not work.");
    expect(texts().some((t: string) => t.startsWith("You have until"))).toBe(true);
    const bar = byId("bar")[0];
    expect(bar.props.layout).toBe("secondary-primary");
    expect(bar.props.secondary.label).toBe("Go back");
    expect(bar.props.primary).toMatchObject({ label: "Send to Renit", disabled: true });
    expect(byId("get-help")[0].props.layout).toBe("list");
    expect(byId("confirm")[0].props.footer).toBe("sheet");
    expect(mockPresent).not.toHaveBeenCalled();
  });

  it("seeded: starts filled, with the photos and no hold, and presents the confirm sheet once it is measured", () => {
    render(SEED);
    expect(byId("statement")[0].props.value).toBe(SEED.statement);
    expect(byId("photos")[0].props.photos).toEqual(SEED.photos.map((uri) => ({ uri, url: null })));
    expect(texts()).not.toContain("Say what does not work.");
    expect(byId("bar")[0].props.primary.disabled).toBe(false);
    expect(mockPresent).toHaveBeenCalledTimes(1);
    expect(mockReport).not.toHaveBeenCalled();
  });

  it("ignores the seed outside __DEV__", () => {
    g.__DEV__ = false;
    render(SEED);
    expect(byId("statement")[0].props.value).toBe("");
    expect(byId("photos")[0].props.photos).toEqual([]);
    expect(mockPresent).not.toHaveBeenCalled();
  });

  it("blocked (33745): the warning Notice, no form, and a full-width outlined Go back with the 16/24 label", () => {
    render(undefined, { ...single, can: ["get_help"], server_time: "2026-10-25T06:30:00Z" });
    expect(byId("statement")).toHaveLength(0);
    expect(byId("notice-warning")[0].props.children).toBe(
      "The 24 hours to report a fault have passed. Use Get help to talk to Renit's desk."
    );
    const button = byId("button")[0];
    expect(button.props).toMatchObject({ variant: "outline", accessibilityLabel: "Go back" });
    // The kit OutlineLabel with no tone: inside the Button it takes the Button's resolved colour, as the old copy did.
    expect(byId("outline-label:none")[0].props.children).toBe("Go back");
    expect(texts()).not.toContain("Say what does not work.");
  });
});
