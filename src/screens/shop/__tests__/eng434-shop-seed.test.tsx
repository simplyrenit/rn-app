import { afterEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
// No type package for it is installed (it comes with jest-expo); the tests only need create and act.
// @ts-ignore
import TestRenderer, { act } from "react-test-renderer";

// ENG-434 group A: the `design` route-param seeds of the shop's handover, courier handover and return (seeded, unseeded,
// `__DEV__` false), which bar each screen draws, and the frames' words printed by the code from the 09 fixtures' clocks.

let mockParams: any;
let mockShopBooking: any;

jest.mock("@/backend/handover", () => ({ setDayStatus: jest.fn(), startRental: jest.fn() }));
jest.mock("@/backend/shop-today", () => ({ refreshShop: jest.fn() }));
jest.mock("@/backend/shop-courier", () => ({ handedToRider: jest.fn(), markPacked: jest.fn() }));
jest.mock("@/backend/shop-bookings", () => ({ answerEarlyReturn: jest.fn() }));
jest.mock("@/backend/shop-ring", () => ({
  shopBookingQueryKey: (n: string) => ["shop-booking", n],
  useShopBooking: () => ({ data: mockShopBooking, dataUpdatedAt: Date.now(), isError: false, refetch: jest.fn() }),
}));
jest.mock("@/backend/claims", () => ({ useClaimKinds: () => [] }));
jest.mock("react-query", () => ({ useQueryClient: () => ({ setQueryData: jest.fn(), invalidateQueries: jest.fn() }) }));
jest.mock("@react-navigation/native", () => ({ useRoute: () => ({ params: mockParams }), useIsFocused: () => true }));
jest.mock("@/lib/types", () => ({ useTypedNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }) }));
jest.mock("@/lib/theme", () => {
  const { lightColors } = require("@/lib/design-tokens");
  return { useTheme: () => ({ color: lightColors, isDark: false }) };
});
jest.mock("@/lib/toast", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
jest.mock("@/lib/haptics", () => ({ successFeedback: jest.fn() }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock("react-native-heroicons/outline", () => ({ BanknotesIcon: () => null, CheckCircleIcon: () => null, ClockIcon: () => null }));
jest.mock("@/components/booking/use-app-active", () => ({ useAppActive: () => true }));
// The screen's clock is the fixture's `server_time`.
jest.mock("@/components/booking/use-server-now", () => ({ useServerNow: (at: string) => new Date(at) }));
jest.mock("@/components/booking/get-help", () => ({ GetHelp: () => null }));
jest.mock("@/components/booking/timeline", () => ({ Timeline: () => null }));
jest.mock("@/components/claims/claim-rows", () => ({ ClaimRows: () => null }));
jest.mock("@/components/shop/basket-record", () => ({ BasketRecord: () => null }));
jest.mock("@/components/shop/answer-block", () => ({ AnswerBlock: () => null }));
jest.mock("@/components/capture/moment-sets", () => ({ MomentSets: () => null, ReturnSets: () => null }));
jest.mock("@/components/capture/record-card", () => ({
  useRecord: () => ({ number: "", state: "none", view: null, draft: null, open: jest.fn(), openAt: jest.fn(), retry: jest.fn() }),
  RecordCardBody: () => null,
  Records: () => null,
  liftedAction: () => null,
}));
jest.mock("@/components/capture/code", () => {
  const { Text: T } = require("react-native");
  return {
    CODE_LENGTH: 6,
    CodeInput: ({ initialValue }: any) => <T>{`code:${initialValue ?? ""}`}</T>,
    CodeBoxes: ({ code, variant }: any) => <T>{`boxes:${code}:${variant}`}</T>,
  };
});
jest.mock("@/components/handover/parts", () => ({
  CallButton: () => null,
  RiderContact: () => null,
  useGuardedTap: () => ({ running: null, run: jest.fn() }),
}));
jest.mock("@/components/handover/photo-row", () => {
  const { Text: T } = require("react-native");
  return {
    PhotoRow: ({ photos }: any) => <T>{`photos:${photos.length}`}</T>,
    discardEvidence: jest.fn(),
    uploadEvidence: jest.fn(),
  };
});
jest.mock("@/components/booking/parts", () => {
  const { Text: T } = require("react-native");
  return {
    Notice: ({ children }: any) => <T>{children}</T>,
    TextButton: ({ label }: any) => <T>{label}</T>,
    MoneyLine: ({ label, amount }: any) => <T>{`${label} ${amount}`}</T>,
    BookingLoading: () => null,
    BookingLoadError: () => null,
  };
});
jest.mock("@/components/core/non-scrollable-container", () => ({ NonScrollableContainer: ({ children }: any) => children }));
jest.mock("@/components/core", () => {
  const { Pressable, Text: T, TextInput: TI } = require("react-native");
  return {
    Text: ({ children }: any) => <T>{children}</T>,
    TextField: (props: any) => <TI {...props} />,
    SubpageHeader: () => null,
    StatusPill: ({ label, tone }: any) => <T>{`pill:${label}:${tone}`}</T>,
    Chip: ({ label, selected }: any) => <T>{`chip:${label}${selected ? ":selected" : ""}`}</T>,
    ListRow: ({ label, subLabel, onPress, disabled }: any) => <T>{`row:${label}${subLabel ? `:${subLabel}` : ""}${onPress && !disabled ? "" : ":closed"}`}</T>,
    Button: ({ children }: any) => <T>{`button:${children}`}</T>,
    BottomBar: ({ primary, secondary }: any) => (
      <>
        <Pressable>
          <T>{`bar:${primary.label}${primary.disabled ? ":disabled" : ""}`}</T>
        </Pressable>
        {secondary ? <T>{`link:${secondary.label}:${secondary.tone}`}</T> : null}
      </>
    ),
  };
});

// eslint-disable-next-line import/first
import ShopHandoverScreen from "../handover";
// eslint-disable-next-line import/first
import ShopReturnScreen from "../return";
// eslint-disable-next-line import/first
import { fixtures } from "@/dev/design-fixtures/09";

const g = global as any;
let mounted: any[] = [];
const render = (Screen: React.ComponentType, key: string, params: any = fixtures[key].params) => {
  const responses = fixtures[key].responses;
  mockShopBooking = responses[Object.keys(responses).find((k) => k.startsWith("GET /shop/bookings/")) as string];
  mockParams = params;
  let renderer: any;
  act(() => {
    renderer = TestRenderer.create(<Screen />);
  });
  mounted.push(renderer);
  return renderer;
};
const texts = (r: any): string[] =>
  r.root.findAll((n: any) => n.type === "Text").map((n: any) => [].concat(n.props.children).join(""));
const inputs = (r: any): string[] => r.root.findAll((n: any) => n.type === "TextInput").map((n: any) => n.props.value);
const unseeded = (key: string) => {
  const { design, ...plain } = fixtures[key].params as any;
  return plain;
};

afterEach(() => {
  mounted.forEach((r) => act(() => r.unmount()));
  mounted = [];
  g.__DEV__ = true;
  jest.clearAllMocks();
});

describe("shop handover (2094:23133, 23337)", () => {
  it("seeds the typed code, so the bar's Start the rental is live, and prints the frame's words", () => {
    const r = render(ShopHandoverScreen, "2094:23133");
    expect(texts(r)).toEqual(
      expect.arrayContaining([
        "Hand over the DJI Mini 4 Pro",
        "Today · RN-24812 · Self pickup",
        "Kabir A. · collecting 10:00\u00A0– 11:00\u00A0am",
        "pill:Kabir is on the way, 9:52 am:success",
        "pill:Deposit paid:success",
        "chip:Ready for you:selected",
        "chip:Running late",
        "code:482913",
        "bar:Start the rental",
        "row:Kabir hasn't come?:You can report it from 11:30 am, once the window has ended. One day's rent comes to you.:closed",
      ])
    );
  });

  it("starts with no code without a seed, or with __DEV__ false", () => {
    expect(texts(render(ShopHandoverScreen, "2094:23133", unseeded("2094:23133")))).toEqual(
      expect.arrayContaining(["code:", "bar:Start the rental:disabled"])
    );
    g.__DEV__ = false;
    expect(texts(render(ShopHandoverScreen, "2094:23133"))).toEqual(expect.arrayContaining(["code:", "bar:Start the rental:disabled"]));
  });

  it("before the window: the closed buttons, the Deposit due pill, the code notice and no code block", () => {
    const words = texts(render(ShopHandoverScreen, "2094:23337"));
    expect(words).toEqual(
      expect.arrayContaining([
        "Mon 23 Nov · RN-24818 · Delivery · 2.8 km",
        "pill:Deposit due:warning",
        "Deliver to: 14, Pali Hill Road, Bandra West, Mumbai 400050",
        "chip:On my way",
        "These open at 12:00 pm on Mon 23 Nov.",
        "Rohan's code can be typed from 12:00 pm on Mon 23 Nov, 2 hours before the arrival time.",
      ])
    );
    expect(words.some((w) => w.startsWith("code:") || w.startsWith("bar:"))).toBe(false);
  });

  it("rental started: the payout waits for the record, and no bar", () => {
    const words = texts(render(ShopHandoverScreen, "2094:23454"));
    expect(words).toEqual(
      expect.arrayContaining([
        "Rental started · 10:14 am",
        "₹3,600 · Sent on the day of handover",
        "You are paid once your handover record has uploaded.",
        "Renit's fee ₹400",
        "Due back Tue 24 Nov by 11:00 am",
      ])
    );
    expect(words.some((w) => w.startsWith("bar:"))).toBe(false);
  });
});

describe("courier handover (2095:23664, 23805)", () => {
  it("seeds the seal number, so Packed is live in the bar", () => {
    const r = render(ShopHandoverScreen, "2095:23664");
    expect(inputs(r)).toEqual(["R-2207"]);
    expect(texts(r)).toEqual(
      expect.arrayContaining([
        "Pack it for the courier",
        "Meta VR Glasses · RN-24857 · Meera J.",
        "Pack by 9:15 am. The rider is booked once you tap Packed, at pack-by time at the earliest.",
        "Your payout starts once the customer opens it on camera.",
        "bar:Packed",
      ])
    );
  });

  it("starts with no seal without a seed, or with __DEV__ false", () => {
    const r = render(ShopHandoverScreen, "2095:23664", unseeded("2095:23664"));
    expect(inputs(r)).toEqual([""]);
    expect(texts(r)).toContain("bar:Packed:disabled");
    g.__DEV__ = false;
    expect(inputs(render(ShopHandoverScreen, "2095:23664"))).toEqual([""]);
  });

  it("seeds the rider photo, so Handed to rider is live; none without the seed", () => {
    const words = texts(render(ShopHandoverScreen, "2095:23805"));
    expect(words).toEqual(
      expect.arrayContaining(["Rider at your shop", "Suresh K. collects it", "Bike · MH 02 AB 1234", "4471", "photos:1", "bar:Handed to rider"])
    );
    expect(texts(render(ShopHandoverScreen, "2095:23805", unseeded("2095:23805")))).toEqual(
      expect.arrayContaining(["photos:0", "bar:Handed to rider:disabled"])
    );
  });
});

describe("shop return (2096:26964, 27115, 27261)", () => {
  it("before the code: CTA+Text with the red Report a problem link", () => {
    const words = texts(render(ShopReturnScreen, "2096:26964"));
    expect(words).toEqual(
      expect.arrayContaining([
        "Take the Saregama Carvaan radio back",
        "RN-24766 · Neha K. · Sun 22 Nov",
        "bar:All good · show my code",
        "link:Report a problem:danger",
      ])
    );
    expect(words.some((w) => w.startsWith("boxes:"))).toBe(false);
  });

  it("seeds the verdict, so the code shows and the bar goes; not without the seed or with __DEV__ false", () => {
    const words = texts(render(ShopReturnScreen, "2096:27115"));
    expect(words).toEqual(
      expect.arrayContaining([
        "Show Neha this code",
        "boxes:507318:shop",
        "Neha types it to finish the return. The deposit goes back to Neha within 48 hours unless you report a problem in the next 24 hours.",
        "Hide the code",
      ])
    );
    expect(words.some((w) => w.startsWith("bar:"))).toBe(false);
    expect(texts(render(ShopReturnScreen, "2096:27115", unseeded("2096:27115")))).toContain("bar:All good · show my code");
    g.__DEV__ = false;
    expect(texts(render(ShopReturnScreen, "2096:27115"))).toContain("bar:All good · show my code");
  });

  // The frame's row says "on Mon 23 Nov" where the code's deadline label says "tomorrow" for the next day (code copy wins).
  it("returned: the window to report a problem", () => {
    expect(texts(render(ShopReturnScreen, "2096:27261"))).toEqual(
      expect.arrayContaining([
        "Saregama Carvaan radio is back",
        "Returned · 7:42 pm",
        "You can report a problem until 7:42 pm on Mon 23 Nov. If nothing is reported by then, the deposit goes back to Neha by itself.",
        "row:Report a problem:You have until 7:42 pm tomorrow.",
      ])
    );
  });
});

describe("courier return (2096:27377, 27556)", () => {
  it("arriving, and back at the shop with the receipt notice", () => {
    expect(texts(render(ShopReturnScreen, "2096:27377"))).toEqual(
      expect.arrayContaining(["Item arriving", "Item arriving Thu 26 Nov, 4:00\u00A0– 6:00\u00A0pm: it is with the rider now"])
    );
    expect(texts(render(ShopReturnScreen, "2096:27556"))).toEqual(
      expect.arrayContaining([
        "Meta VR Glasses is back",
        "Returned · 5:02 pm",
        "When the rider hands it over, check the seal, then record its condition before you open anything else. A problem can be reported with that record. The seal should read R-3310.",
      ])
    );
  });
});
