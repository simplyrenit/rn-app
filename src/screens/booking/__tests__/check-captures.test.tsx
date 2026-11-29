import { afterEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { Text } from "react-native";
// @ts-ignore: no type package for it (it comes with jest-expo); the test only needs create and act.
import TestRenderer, { act } from "react-test-renderer";

// ENG-431 G3: "Check before you take it" on its fixtures (06 2090:20802, 20980). The `shown` seed starts the code
// shown; each seeded case is paired with the unseeded one and with `__DEV__` false.
let mockParams: any;

jest.mock("@/lib/theme", () => {
  const { lightColors } = require("@/lib/design-tokens");
  return { useTheme: () => ({ color: lightColors, isDark: false }) };
});
jest.mock("@react-navigation/native", () => ({ useRoute: () => ({ params: mockParams }), useIsFocused: () => true }));
jest.mock("@/lib/types", () => ({ useTypedNavigation: () => ({ navigate: jest.fn() }) }));
jest.mock("react-query", () => ({ useQueryClient: () => ({ invalidateQueries: jest.fn() }) }));
jest.mock("@/components/booking/use-app-active", () => ({ useAppActive: () => true }));
jest.mock("@/backend/bookings", () => ({
  useBooking: () => {
    const { fixtures } = require("@/dev/design-fixtures/06-courier");
    return { data: fixtures["2090:20802"].responses["GET /api/bookings/RN-24831/"], dataUpdatedAt: 0, refetch: jest.fn() };
  },
}));
jest.mock("@/backend/captures", () => ({ useShotList: () => ({ data: { video_required: true } }) }));
jest.mock("@/components/capture/code", () => {
  const { Text: RNText } = require("react-native");
  return { CodeBoxes: ({ code }: any) => <RNText>{`code ${code}`}</RNText> };
});
jest.mock("@/components/capture/moment-sets", () => ({ MomentSets: () => null }));
jest.mock("@/components/capture/record-card", () => ({ RecordCardBody: () => null, useRecord: () => ({ state: "none", open: jest.fn() }) }));
jest.mock("@/components/core/non-scrollable-container", () => ({ NonScrollableContainer: ({ children }: any) => children }));
jest.mock("@/components/booking/parts", () => {
  const { View, Text: RNText } = require("react-native");
  return {
    BookingLoadError: () => null,
    BookingLoading: () => null,
    Notice: ({ children }: any) => <View>{children}</View>,
    TextButton: ({ label }: any) => <RNText>{label}</RNText>,
    BottomBar: ({ children, smallPrint, layout }: any) => (
      <View testID={`bar-${layout ?? "default"}`}>
        {smallPrint ? <RNText>{`small: ${smallPrint}`}</RNText> : null}
        {children}
      </View>
    ),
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
  };
});
jest.mock("@/components/core", () => {
  const { Text: RNText } = require("react-native");
  return {
    Button: ({ children }: any) => <RNText>{children}</RNText>,
    SubpageHeader: ({ title }: any) => <RNText>{title}</RNText>,
    Text: ({ children }: any) => <RNText>{children}</RNText>,
  };
});

// eslint-disable-next-line import/first
import { fixtures } from "@/dev/design-fixtures/06-courier";
// eslint-disable-next-line import/first
import { recordState } from "@/lib/capture";
// eslint-disable-next-line import/first
import CheckCapturesScreen from "../check-captures";

let renderer: any;
const render = (design?: object) => {
  mockParams = { number: "RN-24831", ...(design ? { design } : {}) };
  act(() => {
    renderer = TestRenderer.create(<CheckCapturesScreen />);
  });
  return renderer.root.findAllByType(Text).map((n: any) => n.props.children);
};
const g = globalThis as { __DEV__?: boolean };
afterEach(() => {
  act(() => renderer?.unmount());
  g.__DEV__ = true;
});

describe("CheckCaptures", () => {
  it("both sets in (20802): show my code, the small print above the bar, the brand link", () => {
    const texts = render();
    expect(texts).toContain("Both sets are in. Compare them with the Bluetooth speaker in front of you.");
    expect(texts).toContain("All good · show my code");
    expect(texts).toContain("small: The shop types your code to start the rental.");
    expect(texts).toContain("Not as described");
    expect(renderer.root.findAll((n: any) => n.props.testID === "bar-cta-text")).not.toHaveLength(0);
    expect(texts).not.toContain("Your handover code");
  });

  it("seed shown (20980): the code, Hide my code, no small print", () => {
    const texts = render({ shown: true });
    expect(texts).toContain("Your handover code");
    expect(texts).toContain("code 482915");
    expect(texts).toContain("Hide my code");
    expect(texts.some((t: unknown) => typeof t === "string" && t.startsWith("small:"))).toBe(false);
  });

  it("ignores the seed outside __DEV__", () => {
    g.__DEV__ = false;
    const texts = render({ shown: true });
    expect(texts).not.toContain("Your handover code");
    expect(texts).toContain("All good · show my code");
  });

  it("neither record card draws anything when both sets are in", () => {
    const booking = fixtures["2090:20802"].responses["GET /api/bookings/RN-24831/"] as any;
    for (const forOther of [false, true]) {
      expect(recordState({ moment: "handover", booking, onServer: true, draft: null, forOther })).toBe("none");
    }
  });
});
