import { afterEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { StyleSheet } from "react-native";
// No type package for it is installed (it comes with jest-expo); the tests only need create and act.
// @ts-ignore
import TestRenderer, { act } from "react-test-renderer";

// ENG-432 G4: the customer's report, the customer's claims and the two report-confirm sheets (07 2089:25685 … 34192).
// The 07-claims fixtures print the frames' words through the code's own copy builders; the 07 looks are the customer's
// only (09's shop paths keep Bold and their 16/24 gaps); the `design` seeds (error, camera, confirm) are read in dev and
// ignored when `__DEV__` is false.

let mockParams: any;
let mockClaimRead: any;
let mockShopBooking: any;
let mockBooking: any;
let mockCamera: string | null = "granted";

jest.mock("@/backend/bookings", () => ({ bookingQueryKey: (n: string) => ["booking", n], fetchBooking: jest.fn() }));
jest.mock("@/backend/handover", () => ({ reportNoShow: jest.fn(), reportOwnerAbsent: jest.fn() }));
jest.mock("@/backend/shop-today", () => ({ refreshShop: jest.fn() }));
jest.mock("@/backend/shop-ring", () => ({
  shopBookingQueryKey: (n: string) => ["shop-booking", n],
  fetchShopBooking: jest.fn(),
  useShopBooking: () => ({ data: mockShopBooking, dataUpdatedAt: Date.now(), isError: false }),
}));
jest.mock("@/backend/claims", () => ({
  claimQueryKey: (id: number) => ["claim", id],
  fetchClaim: jest.fn(),
  findMyReport: jest.fn(),
  reportDamage: jest.fn(),
  replyToClaim: jest.fn(),
  useClaimKinds: () => [],
  useClaim: () => ({ data: mockClaimRead, dataUpdatedAt: Date.now(), isError: false, refetch: jest.fn() }),
}));
jest.mock("react-query", () => ({
  useQueryClient: () => ({ setQueryData: jest.fn(), invalidateQueries: jest.fn() }),
  // The claim's own booking read (33797's bring-it-back line); the chain read is never enabled by these fixtures.
  useQuery: (key: unknown[], _fn: unknown, options: { enabled?: boolean }) => ({
    data: options?.enabled && key.length === 2 ? mockBooking : undefined,
  }),
}));
jest.mock("@react-navigation/native", () => ({
  useRoute: () => ({ params: mockParams }),
  useIsFocused: () => true,
  StackActions: { replace: jest.fn() },
  NavigationRouteContext: require("react").createContext(undefined),
}));
jest.mock("expo-image-picker", () => ({ useCameraPermissions: () => [mockCamera ? { status: mockCamera } : null, jest.fn(), jest.fn()] }));
jest.mock("@/lib/types", () => ({ useTypedNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn(), dispatch: jest.fn() }) }));
jest.mock("@/lib/theme", () => {
  const { lightColors } = require("@/lib/design-tokens");
  return { useTheme: () => ({ color: lightColors, isDark: false }) };
});
jest.mock("@/lib/toast", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock("react-native-heroicons/outline", () => ({ CheckCircleIcon: () => null, CheckIcon: () => null, ClockIcon: () => null }));
jest.mock("@/components/booking/use-app-active", () => ({ useAppActive: () => true }));
jest.mock("@/components/booking/payments-list", () => ({ PaymentsList: () => null }));
jest.mock("@/components/booking/get-help", () => ({ GetHelp: () => null }));
jest.mock("@/components/claims/evidence", () => {
  const { Text: T } = require("react-native");
  return { EvidenceStrip: ({ urls, size }: any) => <T testID="evidence">{`evidence:${urls.length}:${size ?? 72}`}</T> };
});
jest.mock("@/components/core/non-scrollable-container", () => ({ NonScrollableContainer: ({ children }: any) => children }));
jest.mock("@/components/handover/photo-row", () => {
  const { Text: T } = require("react-native");
  return {
    PhotoRow: ({ photos }: any) => <T testID="photos">{`photos:${photos.length}`}</T>,
    discardEvidence: jest.fn(),
    uploadEvidence: jest.fn(),
    uploadPhotos: async (photos: any[]) => ({ photos, failed: 0 }),
  };
});
jest.mock("@/components/booking/parts", () => {
  const { Pressable, Text: T, View: V } = require("react-native");
  return {
    Notice: ({ children, icon }: any) => <T testID={`notice:${icon ?? "tone"}`}>{children}</T>,
    Panel: ({ children, style }: any) => <V testID="panel" style={style}>{children}</V>,
    BottomBar: ({ children }: any) => <V>{children}</V>,
    BookingLoading: () => null,
    BookingLoadError: () => null,
    TextButton: ({ label, align }: any) => (
      <Pressable testID={`link:${align ?? "center"}`}>
        <T>{label}</T>
      </Pressable>
    ),
  };
});
const mockSheets: any[] = [];
const mockPresent = jest.fn();
jest.mock("@/components/core/confirm-sheet", () => {
  const R = require("react");
  const { Text: T } = require("react-native");
  return {
    ConfirmSheet: R.forwardRef((props: any, ref: any) => {
      R.useImperativeHandle(ref, () => ({ present: mockPresent, dismiss: jest.fn() }));
      mockSheets.push(props);
      return <T>{`confirm:${props.confirmLabel}`}</T>;
    }),
  };
});
jest.mock("@/components/core", () => {
  const { Pressable, Text: T, TextInput: TI } = require("react-native");
  return {
    Text: ({ children, fontWeight, style }: any) => (
      <T testID={fontWeight} style={style}>
        {children}
      </T>
    ),
    TextField: (props: any) => <TI {...props} />,
    SubpageHeader: () => null,
    Button: ({ children, onPress }: any) => (
      <Pressable onPress={onPress}>
        <T>{children}</T>
      </Pressable>
    ),
    BottomBar: ({ primary, secondary }: any) => (
      <>
        {secondary ? <T>{`bar:${secondary.label}`}</T> : null}
        {primary ? <T>{`bar:${primary.label}`}</T> : null}
      </>
    ),
  };
});

// eslint-disable-next-line import/first
import ReportScreen from "../report";
// eslint-disable-next-line import/first
import ShopReportProblemScreen from "../../shop/report-problem";
// eslint-disable-next-line import/first
import ClaimScreen from "../claim";
// eslint-disable-next-line import/first
import { CameraOffNotice } from "@/components/capture/camera-off";
// eslint-disable-next-line import/first
import { NavigationRouteContext } from "@react-navigation/native";
// eslint-disable-next-line import/first
import { fixtures } from "@/dev/design-fixtures/07-claims";
// eslint-disable-next-line import/first
import { fixtures as s09c } from "@/dev/design-fixtures/09-c";
// eslint-disable-next-line import/first
import { readClaim } from "@/lib/claims";
// eslint-disable-next-line import/first
import { dayErrorText } from "@/lib/day-of";

const g = global as any;
let mounted: any[] = [];
const render = (element: React.ReactElement) => {
  let renderer: any;
  act(() => {
    renderer = TestRenderer.create(element);
  });
  mounted.push(renderer);
  return renderer;
};
const screen = (Screen: React.ComponentType, params: any) => {
  mockParams = params;
  return render(<Screen />);
};
const texts = (r: any): string[] =>
  r.root
    .findAll((n: any) => n.type === "Text")
    .map((n: any) => [].concat(n.props.children).join(""));
/** The weight the screen asked for on the text that reads `words`. */
const weightOf = (r: any, words: string): string | undefined =>
  r.root.findAll((n: any) => n.type === "Text" && [].concat(n.props.children).join("") === words)[0]?.props.testID;
/** The host Panel views (the mock's composite carries the same testID). */
const panels = (r: any): any[] => r.root.findAll((n: any) => n.type === "View" && n.props.testID === "panel");
/** The scroll body's gap between its parts. */
const bodyGap = (r: any): number => r.root.findAll((n: any) => n.props.contentContainerStyle)[0].props.contentContainerStyle.gap;
const gaps = (r: any): number[] =>
  r.root
    .findAll((n: any) => n.type === "View" && typeof StyleSheet.flatten(n.props.style)?.gap === "number")
    .map((n: any) => StyleSheet.flatten(n.props.style).gap);

const body = (key: string, part: string, from: Record<string, any> = fixtures): any => {
  const responses = from[key].responses;
  return responses[Object.keys(responses).find((k) => k.includes(part)) as string];
};
const claimOf = (key: string) => {
  const claim = readClaim(body(key, "/claims/").claim)!;
  return { claim, serverTime: claim.server_time };
};

afterEach(() => {
  mounted.forEach((r) => act(() => r.unmount()));
  mounted = [];
  mockSheets.length = 0;
  mockCamera = "granted";
  mockBooking = undefined;
  g.__DEV__ = true;
  jest.clearAllMocks();
});

describe("the customer's report (25685 / 25743 / 25800)", () => {
  it("prints the frames' words, with the title and photo groups at 4 and 12", () => {
    const r = screen(ReportScreen, fixtures["2089:25685"].params);
    expect(texts(r)).toEqual(
      expect.arrayContaining(["The shop isn't here", "A photo of the shop, taken now", "photos:0", "bar:Go back", "bar:Tell Renit"])
    );
    expect(gaps(r)).toEqual(expect.arrayContaining([4, 12]));
    const handover = screen(ReportScreen, fixtures["2089:25743"].params);
    expect(texts(handover)).toEqual(expect.arrayContaining(["The shop did not come", "photos:1", "bar:Report it"]));
  });

  it("keeps the shop's 16 between every part (09 2095:23918)", () => {
    const r = screen(ReportScreen, s09c["2095:23918"].params);
    expect(gaps(r)).not.toContain(4);
    expect(gaps(r)).not.toContain(12);
  });

  it("says a refusal above the bar, Medium in dangerStrong, from the seed in dev only", () => {
    const r = screen(ReportScreen, fixtures["2089:25800"].params);
    expect(texts(r)).toContain("This opens at 6:30 pm.");
    expect(weightOf(r, "This opens at 6:30 pm.")).toBe("font-medium");
    g.__DEV__ = false;
    expect(texts(screen(ReportScreen, fixtures["2089:25800"].params))).not.toContain("This opens at 6:30 pm.");
  });

  it("is the words `dayErrorText` gives a too-early refusal", () => {
    const now = new Date("2026-10-26T12:00:00+05:30");
    const refused = { status: 409, code: "too_early", message: "", details: { from: "2026-10-26T18:30:00+05:30" } };
    expect(dayErrorText(refused as any, now)).toBe("This opens at 6:30 pm.");
  });
});

describe("the camera-off notice (25858) and its seed", () => {
  const notice = (params: any) =>
    render(
      <NavigationRouteContext.Provider value={{ key: "r", name: "BookingReport", params } as any}>
        <CameraOffNotice>Camera access is off for Renit, so a photo can't be taken. Allow it in Settings.</CameraOffNotice>
      </NavigationRouteContext.Provider>
    );

  it("draws the warning and the start-aligned link 8 apart when the seed says off", () => {
    const r = notice(fixtures["2089:25858"].params);
    expect(texts(r)).toEqual(["Camera access is off for Renit, so a photo can't be taken. Allow it in Settings.", "Open Settings"]);
    expect(r.root.findByProps({ testID: "link:start" })).toBeTruthy();
    expect(gaps(r)).toEqual([8]);
  });

  it("draws nothing when the seed says on, even with the camera denied", () => {
    mockCamera = "denied";
    expect(notice(fixtures["2089:25685"].params).toJSON()).toBeNull();
  });

  it("follows the real permission without a seed, or with __DEV__ false", () => {
    mockCamera = "denied";
    expect(notice({}).toJSON()).not.toBeNull();
    mockCamera = "granted";
    g.__DEV__ = false;
    expect(notice(fixtures["2089:25858"].params).toJSON()).toBeNull();
  });
});

describe("the customer's claims (33797 / 33857 / 33929 / 33989)", () => {
  it("33797: the fault open, its bring-it-back warning and the shop's reply time", () => {
    mockClaimRead = claimOf("2089:33797");
    mockBooking = body("2089:33797", "/api/bookings/");
    const r = screen(ClaimScreen, fixtures["2089:33797"].params);
    expect(texts(r)).toEqual(
      expect.arrayContaining([
        "Fault report",
        "RN-24831 · Bluetooth speaker · Sat 24 – Mon 26 Oct",
        "Waiting for Renit's decision",
        "Renit decides by the end of tomorrow.",
        "You raised this. Sent 4:50 pm.",
        "The item goes back first: bring it back by 4:50 pm tomorrow. Any refund is paid once it is back.",
        "The shop can reply once, until 4:50 pm tomorrow.",
        "evidence:2:64",
      ])
    );
    // The warning glyph (no clock), the card 16 inside, the body 16 apart, SemiBold heads.
    expect(r.root.findByProps({ testID: "notice:tone" })).toBeTruthy();
    expect(panels(r)[0].props.style).toMatchObject({ padding: 16, gap: 8 });
    expect(weightOf(r, "Waiting for Renit's decision")).toBe("font-semibold");
    expect(weightOf(r, "What was reported")).toBe("font-semibold");
    expect(bodyGap(r)).toBe(16);
  });

  it("33857 / 34117: the reply form, bare and 8 apart, and its confirm on the Sheet footer", () => {
    mockClaimRead = claimOf("2089:33857");
    const r = screen(ClaimScreen, fixtures["2089:33857"].params);
    expect(texts(r)).toEqual(
      expect.arrayContaining([
        "Damage",
        "The shop raised this. Sent 6:40 pm.",
        "₹1,200 asked for, of the ₹3,000 deposit",
        "You can reply once, by 6:00 pm on Tue 27 Oct. Say what happened and add photos if you have them.",
        "photos:1",
        "bar:Send reply",
      ])
    );
    expect(weightOf(r, "₹1,200 asked for, of the ₹3,000 deposit")).toBe("font-semibold");
    // One Panel (What was reported); the reply form is not boxed.
    expect(panels(r)).toHaveLength(1);
    const sheet = mockSheets[mockSheets.length - 1];
    expect(sheet.footer).toBe("sheet");
    act(() => sheet.onReady(278));
    expect(mockPresent).not.toHaveBeenCalled();
  });

  it("34117: the confirm seed presents the sheet once it is measured, in dev only", () => {
    mockClaimRead = claimOf("2089:34117");
    screen(ClaimScreen, fixtures["2089:34117"].params);
    act(() => mockSheets[mockSheets.length - 1].onReady(278));
    expect(mockPresent).toHaveBeenCalledTimes(1);
    mockPresent.mockClear();
    g.__DEV__ = false;
    screen(ClaimScreen, fixtures["2089:34117"].params);
    act(() => mockSheets[mockSheets.length - 1].onReady(278));
    expect(mockPresent).not.toHaveBeenCalled();
  });

  it("33929: your reply, sent", () => {
    mockClaimRead = claimOf("2089:33929");
    const r = screen(ClaimScreen, fixtures["2089:33929"].params);
    expect(texts(r)).toEqual(expect.arrayContaining(["Your reply", "Sent 7:15 pm", "evidence:1:64"]));
    expect(panels(r)).toHaveLength(2);
  });

  it("33989: decided, its effects SemiBold, every moment with its day", () => {
    mockClaimRead = claimOf("2089:33989");
    const r = screen(ClaimScreen, fixtures["2089:33989"].params);
    expect(texts(r)).toEqual(
      expect.arrayContaining([
        "Renit upheld this claim",
        "You raised this. Sent Sat 24 Oct, 4:50 pm.",
        "The shop's reply",
        "Sent Mon 26 Oct, 10:05 am",
        "What Renit decided",
        "Rent and booking amount, back to your card",
        "Refund",
        "₹1,199",
        "Noted on SkyHire Rentals' record",
        "On the record",
        "Decided Tue 27 Oct, 11:20 am",
      ])
    );
    expect(weightOf(r, "₹1,199")).toBe("font-semibold");
    expect(gaps(r)).toContain(12);
  });

  it("keeps the shop's side Bold, 72 tiles and 24 apart (09 2097:28775)", () => {
    mockClaimRead = claimOf2(s09c, "2097:28775");
    const r = screen(ClaimScreen, s09c["2097:28775"].params);
    expect(weightOf(r, "Renit upheld this claim")).toBe("font-bold");
    expect(weightOf(r, "What was reported")).toBe("font-bold");
    expect(texts(r)).toContain("evidence:2:72");
    expect(bodyGap(r)).toBe(24);
    expect(panels(r)).toHaveLength(0);
  });
});

describe("the shop's report-confirm sheet (34192)", () => {
  it("draws the Sheet footer, names Aarav, and opens from the seed in dev only", () => {
    mockShopBooking = body("2089:34192", "/shop/bookings/");
    screen(ShopReportProblemScreen, fixtures["2089:34192"].params);
    const sheet = mockSheets[mockSheets.length - 1];
    expect(sheet.footer).toBe("sheet");
    expect(sheet.body).toBe("You are asking for ₹1,200 of the deposit. A report can't be taken back, and Aarav can reply once.");
    act(() => sheet.onReady(258));
    expect(mockPresent).toHaveBeenCalledTimes(1);
    mockPresent.mockClear();
    // 09's own fixture has no confirm seed: nothing opens.
    mockShopBooking = body("2097:28524", "/shop/bookings/", s09c);
    screen(ShopReportProblemScreen, s09c["2097:28524"].params);
    act(() => mockSheets[mockSheets.length - 1].onReady(258));
    expect(mockPresent).not.toHaveBeenCalled();
  });
});

function claimOf2(from: Record<string, any>, key: string) {
  const claim = readClaim(body(key, "/claims/", from).claim)!;
  return { claim, serverTime: claim.server_time };
}
