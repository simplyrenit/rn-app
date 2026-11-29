import { afterEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
// No type package for it is installed (it comes with jest-expo); the tests only need create and act.
// @ts-ignore
import TestRenderer, { act } from "react-test-renderer";

// ENG-434 group C: the `design` route-param seeds of the no-show report, report a problem and the claim (seeded, unseeded,
// `__DEV__` false), the claim's reply bar (only while the reply is open, one send for a double tap), and the frames' words
// printed by the code from the 09-c fixtures' clocks.

let mockParams: any;
let mockClaimRead: any;
let mockShopBooking: any;
const mockReply = jest.fn(async (..._args: unknown[]) => new Promise<never>(() => undefined));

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
  replyToClaim: (...args: unknown[]) => mockReply(...args),
  useClaimKinds: () => [],
  useClaim: () => ({ data: mockClaimRead, dataUpdatedAt: Date.now(), isError: false, refetch: jest.fn() }),
}));
jest.mock("react-query", () => ({
  useQueryClient: () => ({ setQueryData: jest.fn(), invalidateQueries: jest.fn() }),
  useQuery: () => ({ data: undefined }),
}));
jest.mock("@react-navigation/native", () => ({
  useRoute: () => ({ params: mockParams }),
  useIsFocused: () => true,
  StackActions: { replace: jest.fn() },
}));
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
// ENG-440-B: the 09 rows hug their text (`padded`, 390x70) and the 09 photo rows draw R5; the mocks print which.
jest.mock("@/components/booking/get-help", () => {
  const { Text: T } = require("react-native");
  return { GetHelp: ({ padded }: any) => <T testID="help">{padded ? "help:padded" : "help:72"}</T> };
});
jest.mock("@/components/claims/evidence", () => ({ EvidenceStrip: () => null }));
jest.mock("@/components/core/non-scrollable-container", () => ({ NonScrollableContainer: ({ children }: any) => children }));
jest.mock("@/components/handover/photo-row", () => {
  const { Text: T } = require("react-native");
  return {
    PhotoRow: ({ photos, layout }: any) => (
      <T testID="photos" accessibilityHint={layout ?? "row"}>{`photos:${photos.length}`}</T>
    ),
    discardEvidence: jest.fn(),
    uploadEvidence: jest.fn(),
    uploadPhotos: async (photos: any[]) => ({ photos, failed: 0 }),
  };
});
jest.mock("@/components/booking/parts", () => {
  const { Text: T, View: V } = require("react-native");
  return {
    Notice: ({ children }: any) => <T>{children}</T>,
    Panel: ({ children }: any) => <V>{children}</V>,
    BottomBar: ({ children }: any) => <V>{children}</V>,
    BookingLoading: () => null,
    BookingLoadError: () => null,
  };
});
jest.mock("@/components/core/confirm-sheet", () => {
  const R = require("react");
  const { Pressable, Text: T } = require("react-native");
  return {
    ConfirmSheet: R.forwardRef(({ onConfirm, confirmLabel }: any, ref: any) => {
      R.useImperativeHandle(ref, () => ({ present: jest.fn(), dismiss: jest.fn() }));
      return (
        <Pressable testID="confirm" onPress={onConfirm}>
          <T>{`confirm:${confirmLabel}`}</T>
        </Pressable>
      );
    }),
  };
});
jest.mock("@/components/core", () => {
  const { Pressable, Text: T, TextInput: TI } = require("react-native");
  return {
    Text: ({ children }: any) => <T>{children}</T>,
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
        {primary ? (
          <Pressable testID="bar" onPress={primary.onPress}>
            <T>{`bar:${primary.label}`}</T>
          </Pressable>
        ) : null}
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
import { fixtures } from "@/dev/design-fixtures/09-c";
// eslint-disable-next-line import/first
import { fixtures as fixtures07 } from "@/dev/design-fixtures/07-claims";
// eslint-disable-next-line import/first
import { readClaim } from "@/lib/claims";

const g = global as any;
let mounted: any[] = [];
const render = (Screen: React.ComponentType, params: any) => {
  mockParams = params;
  let renderer: any;
  act(() => {
    renderer = TestRenderer.create(<Screen />);
  });
  mounted.push(renderer);
  return renderer;
};
const texts = (r: any): string[] =>
  r.root
    .findAll((n: any) => n.type === "Text")
    .map((n: any) => [].concat(n.props.children).join(""));
const inputs = (r: any): string[] => r.root.findAll((n: any) => n.type === "TextInput").map((n: any) => n.props.value);

/** The fixture's GET body whose key holds `part`. */
const body = (key: string, part: string): any => {
  const responses = fixtures[key].responses;
  return responses[Object.keys(responses).find((k) => k.includes(part)) as string];
};
const claimOf = (key: string) => {
  const claim = readClaim(body(key, "/claims/").claim)!;
  return { claim, serverTime: claim.server_time };
};

afterEach(() => {
  mounted.forEach((r) => act(() => r.unmount()));
  mounted = [];
  g.__DEV__ = true;
  jest.clearAllMocks();
});

describe("no-show report seed", () => {
  const params = fixtures["2095:23918"].params as any;
  it("shows the seeded photo and the frame's words", () => {
    const r = render(ReportScreen, params);
    expect(texts(r)).toEqual(expect.arrayContaining(["photos:1", "Kabir did not come", "bar:Go back", "bar:Report it"]));
  });
  it("starts empty without a seed, or with __DEV__ false", () => {
    const { design, ...plain } = params;
    expect(texts(render(ReportScreen, plain))).toContain("photos:0");
    g.__DEV__ = false;
    expect(texts(render(ReportScreen, params))).toContain("photos:0");
  });
});

describe("report a problem seed", () => {
  const params = fixtures["2097:28524"].params as any;
  mockShopBooking = undefined;
  it("fills the form and says the frame's deadline", () => {
    mockShopBooking = body("2097:28524", "/shop/bookings/RN-24766/");
    const r = render(ShopReportProblemScreen, params);
    expect(inputs(r)).toEqual([
      "The front grille is dented and the remote is missing. Both were fine at the handover.",
      "₹1,200",
    ]);
    expect(texts(r)).toEqual(
      expect.arrayContaining(["photos:2", "You have until 7:42 pm on Mon 23 Nov.", "RN-24766 · Saregama Carvaan radio · Neha K."])
    );
  });
  it("starts empty without a seed, or with __DEV__ false", () => {
    mockShopBooking = body("2097:28524", "/shop/bookings/RN-24766/");
    const { design, ...plain } = params;
    expect(inputs(render(ShopReportProblemScreen, plain))).toEqual(["", ""]);
    g.__DEV__ = false;
    const r = render(ShopReportProblemScreen, params);
    expect(inputs(r)).toEqual(["", ""]);
    expect(texts(r)).toContain("photos:0");
  });
  it("is blocked when nothing is left of the deposit (2097:28598)", () => {
    mockShopBooking = body("2097:28598", "/shop/bookings/RN-24766/");
    const r = render(ShopReportProblemScreen, fixtures["2097:28598"].params);
    expect(texts(r)).toEqual(
      expect.arrayContaining([
        "Nothing is left of the deposit to claim against, so a problem can't be reported here. Use Get help to tell Renit's desk what is wrong.",
        "Go back",
      ])
    );
    expect(inputs(r)).toEqual([]);
  });
});

describe("claim", () => {
  it("prints 2097:28652's lines from its clock, with no reply bar", () => {
    mockClaimRead = claimOf("2097:28652");
    const r = render(ClaimScreen, fixtures["2097:28652"].params);
    expect(texts(r)).toEqual(
      expect.arrayContaining([
        "Renit decides by the end of Wed 25 Nov.",
        "You raised this. Sent 8:05 pm.",
        "₹1,200 asked for, of the ₹2,000 deposit",
        "Neha K. can reply once, until 8:05 pm on Mon 23 Nov.",
      ])
    );
    expect(r.root.findAll((n: any) => n.props.testID === "bar")).toHaveLength(0);
  });

  it("prints 2097:28775's decided lines", () => {
    mockClaimRead = claimOf("2097:28775");
    const t = texts(render(ClaimScreen, fixtures["2097:28775"].params));
    expect(t).toEqual(
      expect.arrayContaining([
        "Renit upheld this claim",
        "You raised this. Sent Sun 22 Nov, 8:05 pm.",
        "₹1,000 decided",
        "Neha K.'s reply",
        "Sent Mon 23 Nov, 10:02 am",
        "Paid to you from Neha K.'s deposit",
        "From the deposit",
        "Decided Wed 25 Nov, 11:20 am",
      ])
    );
  });

  it("seeds the open reply form, draws Send reply in the bar and sends once for a double tap", async () => {
    mockClaimRead = claimOf("2097:28706");
    const r = render(ClaimScreen, fixtures["2097:28706"].params);
    expect(texts(r)).toEqual(
      expect.arrayContaining([
        "Renit decides by the end of tomorrow.",
        "Kabir A. raised this. Sent 10:21 am.",
        "You can reply once, by 6:00 pm on Mon 23 Nov. Say what happened and add photos if you have them.",
        "photos:1",
        "bar:Send reply",
      ])
    );
    expect(inputs(r)[0]).toMatch(/^All three batteries/);
    const confirm = r.root.find((n: any) => n.props.testID === "confirm" && n.props.onPress);
    await act(async () => {
      confirm.props.onPress();
      confirm.props.onPress();
      await Promise.resolve();
    });
    expect(mockReply).toHaveBeenCalledTimes(1);
  });

  it("starts the reply empty without a seed, or with __DEV__ false", () => {
    mockClaimRead = claimOf("2097:28706");
    expect(inputs(render(ClaimScreen, { id: 9302 }))[0]).toBe("");
    g.__DEV__ = false;
    const r = render(ClaimScreen, fixtures["2097:28706"].params);
    expect(inputs(r)[0]).toBe("");
    expect(texts(r)).toContain("photos:0");
  });
});

describe("ENG-440-B: R5 photo row and the 70 Get help on the 09 (owner/shop) side only", () => {
  const layoutOf = (r: any) => r.root.find((n: any) => n.props.testID === "photos" && n.props.accessibilityHint).props.accessibilityHint;
  const helpOf = (r: any) => texts(r).filter((t) => t.startsWith("help:"));

  it("no-show report: r5 for the shop (2095:23918), the default row for the customer (07 2089:25743)", () => {
    expect(layoutOf(render(ReportScreen, fixtures["2095:23918"].params))).toBe("r5");
    expect(layoutOf(render(ReportScreen, fixtures07["2089:25743"].params))).toBe("row");
  });

  it("report a problem: r5 and the padded Get help (2097:28524, 28598)", () => {
    mockShopBooking = body("2097:28524", "/shop/bookings/RN-24766/");
    const r = render(ShopReportProblemScreen, fixtures["2097:28524"].params);
    expect(layoutOf(r)).toBe("r5");
    expect(helpOf(r)).toEqual(["help:padded"]);
    mockShopBooking = body("2097:28598", "/shop/bookings/RN-24766/");
    expect(helpOf(render(ShopReportProblemScreen, fixtures["2097:28598"].params))).toEqual(["help:padded"]);
  });

  it("claim: the owner's reply form draws r5 and the 70 row (2097:28706), the customer's keeps row and 72 (07 2089:33857)", () => {
    mockClaimRead = claimOf("2097:28706");
    const owner = render(ClaimScreen, fixtures["2097:28706"].params);
    expect(layoutOf(owner)).toBe("r5");
    expect(helpOf(owner)).toEqual(["help:padded"]);
    const responses = fixtures07["2089:33857"].responses as any;
    const read = readClaim(responses[Object.keys(responses).find((k) => k.includes("/claims/")) as string].claim)!;
    mockClaimRead = { claim: read, serverTime: read.server_time };
    const customer = render(ClaimScreen, fixtures07["2089:33857"].params);
    expect(layoutOf(customer)).toBe("row");
    expect(helpOf(customer)).toEqual(["help:72"]);
  });
});
