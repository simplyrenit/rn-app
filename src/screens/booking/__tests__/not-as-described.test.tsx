import { afterEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { Text } from "react-native";
// @ts-ignore: no type package for it (it comes with jest-expo); the test only needs create and act.
import TestRenderer, { act } from "react-test-renderer";

// ENG-431 G3: refuse at the door on its fixtures (06 2090:21117, 21182). The seeds only fill the first statement and
// problem; nothing is sent. Each seeded case is paired with the unseeded one and with `__DEV__` false.
let mockParams: any;
let mockFrame = "2090:21117";
const mockSend = jest.fn();

jest.mock("@/lib/theme", () => {
  const { lightColors } = require("@/lib/design-tokens");
  return { useTheme: () => ({ color: lightColors, isDark: false }) };
});
jest.mock("@react-navigation/native", () => ({ useRoute: () => ({ params: mockParams }) }));
jest.mock("@/lib/types", () => ({ useTypedNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }) }));
jest.mock("@/lib/toast", () => ({ toast: { success: jest.fn() } }));
jest.mock("@/lib/use-keyboard-inset", () => ({ useKeyboardInset: () => 0 }));
jest.mock("react-query", () => ({ useQueryClient: () => ({ setQueryData: jest.fn(), invalidateQueries: jest.fn() }) }));
jest.mock("@/backend/handover", () => ({ refuseAtDoor: mockSend }));
jest.mock("@/backend/capture-jobs", () => ({ useCaptureDraft: () => null }));
const response = (suffix: string) => {
  const { fixtures } = require("@/dev/design-fixtures/06-courier");
  const { responses } = fixtures[mockFrame];
  return responses[Object.keys(responses).find((key) => key.endsWith(suffix))!];
};
jest.mock("@/backend/bookings", () => ({
  bookingQueryKey: () => ["booking"],
  useBooking: () => ({ data: response("/") }),
}));
jest.mock("@/backend/captures", () => ({ useCaptures: () => ({ data: response("/captures/") }) }));
jest.mock("@/components/handover/photo-row", () => {
  const { Text: RNText } = require("react-native");
  return {
    PhotoRow: ({ photos, layout }: any) => <RNText>{`photos ${photos.length} ${layout}`}</RNText>,
    discardEvidence: jest.fn(),
    uploadEvidence: jest.fn(),
  };
});
jest.mock("@/components/handover/parts", () => ({ useGuardedTap: () => ({ running: null, run: jest.fn() }) }));
jest.mock("@/components/core/non-scrollable-container", () => ({ NonScrollableContainer: ({ children }: any) => children }));
jest.mock("@/components/core/bottom-bar", () => {
  const { Text: RNText } = require("react-native");
  return {
    BottomBar: ({ layout, secondary, primary }: any) => (
      <RNText>{`${layout}: ${secondary.label} | ${primary.label}${primary.disabled ? " (off)" : ""}`}</RNText>
    ),
  };
});
jest.mock("@/components/booking/parts", () => {
  const { Text: RNText } = require("react-native");
  return { BookingLoadError: () => null, BookingLoading: () => null, Notice: ({ children }: any) => <RNText>{children}</RNText> };
});
jest.mock("@/components/core", () => {
  const { Text: RNText } = require("react-native");
  return {
    SubpageHeader: ({ title }: any) => <RNText>{title}</RNText>,
    Text: ({ children }: any) => <RNText>{children}</RNText>,
    TextField: ({ value }: any) => <RNText>{`field: ${value}`}</RNText>,
  };
});
jest.mock("react-native-heroicons/outline", () => ({ CheckIcon: () => null }));

// eslint-disable-next-line import/first
import NotAsDescribedScreen from "../not-as-described";

const STATEMENT = "The grille on the left side is cracked and the carry strap is missing.";
let renderer: any;
const render = (frame: string, design?: object) => {
  mockFrame = frame;
  mockParams = { number: frame === "2090:21117" ? "RN-24831" : "RN-24852", ...(design ? { design } : {}) };
  act(() => {
    renderer = TestRenderer.create(<NotAsDescribedScreen />);
  });
  return renderer.root.findAllByType(Text).map((n: any) => n.props.children);
};
// The host View of each chosen radio (composite wrappers repeat its props).
const selected = () =>
  renderer.root
    .findAll((n: any) => typeof n.type === "string" && n.props.accessibilityRole === "radio" && n.props.accessibilityState?.selected)
    .map((n: any) => n.findAllByType(Text)[0].props.children);
const g = globalThis as { __DEV__?: boolean };
afterEach(() => {
  act(() => renderer?.unmount());
  g.__DEV__ = true;
});

describe("NotAsDescribed design seed", () => {
  it("21117: the seeded statement, the 6 taken photos in the grid, Go back | Send to Renit live", () => {
    const texts = render("2090:21117", { statement: STATEMENT });
    expect(texts).toContain("Not as described");
    expect(texts).toContain(`field: ${STATEMENT}`);
    expect(texts).toContain("The 6 you just took");
    expect(texts).toContain("photos 6 grid");
    expect(texts).toContain("secondary-primary: Go back | Send to Renit");
  });

  it("without a seed the statement is empty and Send waits for it", () => {
    const texts = render("2090:21117");
    expect(texts).toContain("field: ");
    expect(texts).toContain("Say what is different from the listing.");
    expect(texts).toContain("secondary-primary: Go back | Send to Renit (off)");
  });

  it("21182: the seeded problem is chosen and the courier notice follows it", () => {
    const texts = render("2090:21182", { problem: "seal_broken" });
    expect(texts).toContain("Problem at the door");
    expect(selected()).toEqual(["The seal is broken"]);
    expect(texts).toContain("Anything to add? (optional)");
    expect(texts.some((t: unknown) => typeof t === "string" && t.startsWith("Damage on the way is on Renit"))).toBe(true);
    // Send is live, so the hold line above the bar is not drawn in the diffed state.
    expect(texts).toContain("secondary-primary: Go back | Send to Renit");
  });

  it("ignores the seed outside __DEV__ and never sends", () => {
    g.__DEV__ = false;
    const texts = render("2090:21182", { problem: "seal_broken" });
    expect(selected()).toEqual(["It isn't as described"]);
    expect(texts).not.toContain(`field: ${STATEMENT}`);
    expect(mockSend).not.toHaveBeenCalled();
  });
});
