import { afterEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { Text, View } from "react-native";
// @ts-ignore: no type package for it (it comes with jest-expo); the test only needs create and act.
import TestRenderer, { act } from "react-test-renderer";

// ENG-431 G2: DayOf on its design fixtures (06 2089:35891, 35964, 36101, and the sheets' seeds 36633/36846). The record
// button is the bar (REVIEW b3-01), the link rows are full-bleed List rows, the shut no-show row is a disabled one, and
// the code's own copy is drawn. Clocks print in device-local time; this machine runs in IST, as the devices do.
let mockNow = new Date();
let mockParams: any = {};
const mockOpen = jest.fn();
const mockNotHere = jest.fn();
const mockHelp = jest.fn();

jest.mock("@react-native-async-storage/async-storage", () => require("@react-native-async-storage/async-storage/jest/async-storage-mock"));
jest.mock("@/lib/theme", () => {
  const { lightColors } = require("@/lib/design-tokens");
  return { useTheme: () => ({ color: lightColors, isDark: false }) };
});
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }) }));
jest.mock("react-query", () => ({ useQueryClient: () => ({ invalidateQueries: jest.fn(), setQueryData: jest.fn() }) }));
jest.mock("@/backend/bookings", () => ({ bookingQueryKey: (number: string) => ["booking", number] }));
jest.mock("@/backend/handover", () => ({ setDayStatus: jest.fn(), postReceived: jest.fn() }));
jest.mock("@/components/booking/use-server-now", () => ({ useServerNow: () => mockNow }));
jest.mock("@react-navigation/native", () => ({ useRoute: () => ({ params: mockParams }) }));
jest.mock("@/lib/types", () => ({ useTypedNavigation: () => ({ navigate: jest.fn() }) }));
jest.mock("@/lib/toast", () => ({ toast: { error: jest.fn() } }));
jest.mock("@/lib/events", () => ({ track: jest.fn() }));
jest.mock("@/components/booking/get-help", () => ({
  GetHelp: (props: any) => {
    mockHelp(props);
    return null;
  },
}));
jest.mock("@/components/claims/claim-rows", () => ({ ClaimRows: () => null }));
jest.mock("@/components/capture/code", () => {
  const { Text: T } = require("react-native");
  return { CodeBoxes: ({ code }: any) => <T>{`code ${code}`}</T> };
});
jest.mock("@/components/capture/record-card", () => ({
  RecordCardBody: () => null,
  RecordCard: () => null,
  useRecord: () => ({ state: "start", open: mockOpen }),
}));
jest.mock("@/components/booking/collect-items", () => {
  const R = require("react");
  const actual = jest.requireActual("@/components/booking/collect-items") as any;
  return {
    ...actual,
    NotHereSheet: R.forwardRef(({ line }: any, ref: any) => {
      R.useImperativeHandle(ref, () => ({ present: () => mockNotHere(line?.product.title) }));
      return null;
    }),
  };
});
jest.mock("@/components/booking/parts", () => {
  const { View, Text: T } = require("react-native");
  const Pass = ({ children }: any) => <View>{children}</View>;
  return { Notice: ({ children }: any) => <T>{children}</T>, Panel: Pass, Pill: ({ label }: any) => <T>{label}</T>, TextButton: () => null };
});
jest.mock("@/components/booking/items", () => {
  const { View, Text: T } = require("react-native");
  return {
    ItemRow: ({ title, right, children }: any) => (
      <View>
        <T>{title}</T>
        {right}
        {children}
      </View>
    ),
  };
});
jest.mock("@/components/core/bottom-bar", () => {
  const { Text: T } = require("react-native");
  return { BottomBar: ({ primary }: any) => <T testID="bar">{primary.label}</T> };
});
jest.mock("@/components/core/list-row", () => {
  const { Text: T } = require("react-native");
  return {
    ListRow: ({ label, subLabel, disabled, subLines }: any) => <T>{`${label} | ${subLabel} | ${disabled ? "off" : "on"} | ${subLines}`}</T>,
  };
});
jest.mock("@/components/core", () => {
  const { Text: T, View } = require("react-native");
  return {
    Text: ({ children }: any) => <T>{children}</T>,
    Button: ({ children }: any) => <View>{children}</View>,
  };
});
jest.mock("react-native-heroicons/outline", () => ({ ClockIcon: () => null, MapPinIcon: () => null, CheckCircleIcon: () => null }));
jest.mock("react-native-heroicons/mini", () => ({ ChevronRightIcon: () => null }));
jest.mock("react-native-heroicons/solid", () => ({ CheckIcon: () => null }));

// eslint-disable-next-line import/first
import { fixtures } from "@/dev/design-fixtures/06-dayof";
// eslint-disable-next-line import/first
import { DayOf } from "../day-of";
// eslint-disable-next-line import/first
import { CallButton, StatusChip } from "@/components/handover/parts";

let renderer: any;
const render = (id: string) => {
  const fixture = fixtures[id];
  const booking = Object.values(fixture.responses)[0] as any;
  mockParams = fixture.params;
  mockNow = new Date(booking.server_time);
  act(() => {
    renderer = TestRenderer.create(<DayOf booking={booking} receivedAt={0} />);
  });
  return renderer.root.findAllByType(Text).map((n: any) => n.props.children);
};
const chips = () => renderer.root.findAllByType(StatusChip).map((n: any) => n.props);
afterEach(() => {
  act(() => renderer?.unmount());
  jest.useRealTimers();
  mockHelp.mockClear();
  mockNotHere.mockClear();
});

describe("DayOf, pickup with the calls open (2089:35891)", () => {
  it("draws the frame's texts in its order, the record button in the bar", () => {
    const texts = render("2089:35891");
    const order = [
      "Collect your Bluetooth speaker today",
      "Open in Maps",
      "SkyHire Rentals",
      "12, 4th Cross, HAL 2nd Stage, Indiranagar",
      "10:00\u00A0– 11:00\u00A0am",
      "Arrival window",
      "The shop is ready for you, 9:40 am",
      "On my way",
      "Running late",
      "I am here",
      "Call the shop",
      "Calls are open until you have the item",
      "Bring a photo ID in your own name to the handover. The owner checks the name on it.",
      "Your handover code",
      "code 482915",
      "Show this to the shop only after you have checked the item and both of you have recorded its condition.",
    ];
    const at = order.map((t) => texts.indexOf(t));
    expect(order.filter((_, i) => at[i] < 0)).toEqual([]);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(renderer.root.findByProps({ testID: "bar" }).props.children).toBe("Start recording the condition");
    // Calls are open: the button is not faded.
    expect(renderer.root.findByType(CallButton).findAllByType(View)[1].props.style).toEqual({ opacity: 1 });
  });

  it("the link rows: no-show shut until 11:30 am (its long sub is never cut short), two-line subs, Get help as a List row", () => {
    const texts = render("2089:35891");
    expect(texts).toContain(
      "The shop isn't here? | You can report it from 11:30 am, once the window has ended. You get everything back. | off | 4"
    );
    expect(texts).toContain("Not as described? | Tell Renit before you show the code, with photos. | on | 2");
    expect(texts).toContain("Booking details | The timeline, your payments, changing the time or cancelling. | on | 2");
    expect(mockHelp).toHaveBeenLastCalledWith(expect.objectContaining({ layout: "list", seed: undefined }));
  });

  it("On my way is the chosen chip", () => {
    render("2089:35891");
    expect(chips().map((c: any) => [c.label, c.chosen])).toEqual([
      ["On my way", true],
      ["Running late", false],
      ["I am here", false],
    ]);
  });

  it("36633 / 36742: the help seed reaches GetHelp", () => {
    render("2089:36633");
    expect(mockHelp).toHaveBeenLastCalledWith(expect.objectContaining({ seed: "open" }));
    act(() => renderer.unmount());
    render("2089:36742");
    expect(mockHelp).toHaveBeenLastCalledWith(expect.objectContaining({ seed: "sent" }));
  });
});

describe("DayOf, a basket of three with one ticked (2089:35964)", () => {
  it("draws the ticks, the locked code card and both step headings", () => {
    const texts = render("2089:35964");
    expect(texts).toContain("Collect your 3 items today");
    expect(texts).toContain("Collect these 3 items");
    expect(texts).toContain("Tap Undo if you ticked the wrong item. Your code shows once all 3 are ticked.");
    expect(texts).toEqual(expect.arrayContaining(["PS5 with FIFA", "Got it", "Undo", "Meta VR Glasses", "Bluetooth speaker", "Not here"]));
    expect(texts).toContain("1 · Record the PS5 with FIFA, the Meta VR Glasses and the Bluetooth speaker");
    expect(texts).toContain("2 · Show this code");
    expect(texts).toContain("Tick all 3 items to see your code · 1 of 3 ticked");
    expect(texts.some((t: unknown) => typeof t === "string" && t.startsWith("code "))).toBe(false);
    expect(texts).not.toContain("Bring a photo ID in your own name to the handover. The owner checks the name on it.");
    expect(renderer.root.findByProps({ testID: "bar" }).props.children).toBe("Start recording the condition");
  });

  it("36846: the Not here seed opens the Meta VR Glasses' sheet after mount", () => {
    jest.useFakeTimers();
    render("2089:36846");
    expect(mockNotHere).not.toHaveBeenCalled();
    act(() => {
      jest.advanceTimersByTime(300);
    });
    expect(mockNotHere).toHaveBeenCalledWith("Meta VR Glasses");
  });

  it("unseeded: no sheet opens", () => {
    jest.useFakeTimers();
    render("2089:35964");
    act(() => {
      jest.advanceTimersByTime(300);
    });
    expect(mockNotHere).not.toHaveBeenCalled();
  });
});

describe("DayOf, the shop delivers tomorrow, before the calls open (2089:36101)", () => {
  it("draws the delivery place, the shut taps and the shut call", () => {
    const texts = render("2089:36101");
    expect(texts).toContain("Your Wilson Pro Staff 97 tennis racket arrives tomorrow");
    expect(texts).not.toContain("Open in Maps");
    expect(texts).toContain("Ace Sports brings it to Home");
    expect(texts).toContain("Flat 302, Palm Grove, 80 Feet Rd, Koramangala");
    expect(texts).toContain("These open at 8:00 am on Sun 25 Oct.");
    expect(texts).toContain("Calls open from 8:00 am on Sun 25 Oct until you have the item");
    // The shut call is faded whole on a wrapper (Button's press feedback owns its own opacity).
    const call = renderer.root.findByType(CallButton);
    expect(call.props.faded).toBe(true);
    expect(call.findAllByType(View)[1].props.style).toEqual({ opacity: 0.5 });
    expect(texts).toContain("code 730164");
    expect(chips().map((c: any) => [c.label, c.disabled, c.dimmed])).toEqual([
      ["Ready for you", true, true],
      ["Running late", true, true],
    ]);
    expect(renderer.root.findByProps({ testID: "bar" }).props.children).toBe("Start recording the condition");
  });
});
