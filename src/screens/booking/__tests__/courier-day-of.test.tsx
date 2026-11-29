import { afterEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { Linking, Text } from "react-native";
// @ts-ignore: no type package for it (it comes with jest-expo); the test only needs create and act.
import TestRenderer, { act } from "react-test-renderer";

// ENG-431 G3: CourierDayOf on its design fixtures (06 2089:36971/37117, 37174). The NEW Rider row under plan Decision 2's
// default (its phone disc dials the rider's own phone, the masked Call via Renit stays), "Open it on camera" in the
// bar with the open-by line as the small print above it, and nothing from the record card at `start`.
let mockNow = new Date();
const mockOpen = jest.fn();

jest.mock("@/lib/theme", () => {
  const { lightColors } = require("@/lib/design-tokens");
  return { useTheme: () => ({ color: lightColors, isDark: false }) };
});
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }) }));
jest.mock("@/components/booking/use-server-now", () => ({ useServerNow: () => mockNow }));
jest.mock("@react-navigation/native", () => ({ useRoute: () => ({ params: {} }) }));
jest.mock("@/lib/types", () => ({ useTypedNavigation: () => ({ navigate: jest.fn() }) }));
jest.mock("@/lib/toast", () => ({ toast: { error: jest.fn() } }));
jest.mock("@/components/booking/get-help", () => ({ GetHelp: () => null }));
jest.mock("@/components/claims/claim-rows", () => ({ ClaimRows: () => null }));
jest.mock("@/components/capture/record-card", () => ({
  RecordCardBody: () => null,
  useRecord: () => ({ state: "start", open: mockOpen }),
}));
jest.mock("@/components/booking/parts", () => {
  const { View, Text: RNText } = require("react-native");
  const Pass = ({ children }: any) => <View>{children}</View>;
  return {
    BottomBar: ({ children, smallPrint }: any) => (
      <View testID="bar">
        <RNText>{smallPrint}</RNText>
        {children}
      </View>
    ),
    Notice: Pass,
    Panel: Pass,
  };
});
jest.mock("@/components/handover/parts", () => {
  const { View, Text: RNText } = require("react-native");
  return {
    Block: ({ title, children }: any) => (
      <View>
        <RNText>{title}</RNText>
        {children}
      </View>
    ),
    CallButton: ({ copy }: any) => <RNText>{`${copy.label} | ${copy.note}`}</RNText>,
  };
});
jest.mock("@/components/core/list-row", () => {
  const { Text: RNText } = require("react-native");
  return { ListRow: ({ label }: any) => <RNText>{label}</RNText> };
});
jest.mock("@/components/core", () => {
  const { Text: RNText } = require("react-native");
  return {
    Button: ({ children }: any) => <RNText>{children}</RNText>,
    Text: ({ children }: any) => <RNText>{children}</RNText>,
  };
});
jest.mock("react-native-heroicons/outline", () => ({ ClockIcon: () => null, MapPinIcon: () => null, PhoneIcon: () => null }));
jest.mock("react-native-heroicons/solid", () => ({ CheckIcon: () => null }));

// eslint-disable-next-line import/first
import { fixtures } from "@/dev/design-fixtures/06-courier";
// eslint-disable-next-line import/first
import { CourierDayOf } from "../courier-day-of";

const body = (id: string) => fixtures[id].responses["GET /api/bookings/RN-24852/"] as any;

let renderer: any;
const render = (id: string) => {
  const booking = body(id);
  mockNow = new Date(booking.server_time);
  act(() => {
    renderer = TestRenderer.create(<CourierDayOf booking={booking} receivedAt={0} />);
  });
  return renderer.root.findAllByType(Text).map((n: any) => n.props.children);
};
const labelled = (label: string) => renderer.root.findAll((n: any) => typeof n.type !== "string" && n.props.accessibilityLabel === label);
afterEach(() => act(() => renderer?.unmount()));

describe("CourierDayOf, rider on the way (2089:37117)", () => {
  it("draws the tracker, the Rider row and Open it on camera in the bar", () => {
    const texts = render("2089:37117");
    expect(texts).toContain("Your Coffee machine arrives today");
    expect(texts).toEqual(expect.arrayContaining(["Packed and sealed", "Rider booked", "Picked up", "Delivered", "Rental started"]));
    expect(texts).toContain("Ravi");
    expect(texts).toContain("Bike MH02AB1234");
    // The caption names the number the disc dials (the rider's own); the privacy note belongs to Call via Renit only.
    expect(texts.some((t: unknown) => typeof t === "string" && t.startsWith("The rider's own phone: "))).toBe(true);
    expect(texts).not.toContain("Calls go through Renit, so your number stays private.");
    expect(texts).toContain("Open it on camera");
    expect(texts).toContain("Start recording as soon as the rider hands it to you, with the seal in view.");
    expect(texts).toContain("Renit courier partner brings it to Home");
    expect(texts).toContain("Flat 302, Palm Grove, 80 Feet Rd, Koramangala");
    expect(texts).toEqual(expect.arrayContaining(["Problem at the door?", "Booking details", "When it arrives"]));
  });

  it("Decision 2 default: the phone disc calls the rider, the masked Call via Renit stays beside it", () => {
    const texts = render("2089:37117");
    expect(labelled("Call Ravi")).not.toHaveLength(0);
    expect(labelled("Track rider")).not.toHaveLength(0);
    expect(texts).toContain("Call via Renit | Calls go through Renit, so your number stays private.");
  });

  it("the discs dial the rider and open the tracking page", () => {
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(true as never);
    render("2089:37117");
    act(() => labelled("Call Ravi")[0].props.onPress());
    act(() => labelled("Track rider")[0].props.onPress());
    expect(open).toHaveBeenCalledWith("tel:+919845011223");
    expect(open).toHaveBeenCalledWith("https://track.example.com/RN-24852");
    open.mockRestore();
  });

  it("keeps the row, Track rider and the call when the server sends no rider name", () => {
    const booking = body("2089:37117");
    const nameless = { ...booking, courier: { ...booking.courier, rider: { ...booking.courier.rider, name: null } } };
    mockNow = new Date(booking.server_time);
    act(() => {
      renderer = TestRenderer.create(<CourierDayOf booking={nameless} receivedAt={0} />);
    });
    expect(renderer.root.findAllByType(Text).map((n: any) => n.props.children)).toContain("Your rider");
    expect(labelled("Call the rider")).not.toHaveLength(0);
    expect(labelled("Track rider")).not.toHaveLength(0);
  });
});

describe("CourierDayOf, delivered (2089:37174)", () => {
  it("counts down to open_by in the small print and drops the Rider row", () => {
    const texts = render("2089:37174");
    expect(texts).toContain("Your Coffee machine is here");
    expect(texts).toContain("23 min left. Recording it starts your rental.");
    expect(texts).toContain("Opened on camera");
    expect(texts).not.toContain("Ravi");
    expect(labelled("Track rider")).toHaveLength(0);
  });
});
