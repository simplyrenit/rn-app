import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
// @ts-ignore no type package (comes with jest-expo)
import TestRenderer, { act } from "react-test-renderer";
import type { CaptureDraft } from "@/lib/capture";

// ENG-432 (07 2089:26263): the capture's code step. "Confirm their set" is the bar's primary beside Back, and the dev
// seeds `design.code` / `design.sentTo` fill the boxes and the "sent to" number only when seeded and only in a dev build.
let mockParams: any;
let mockDraft: CaptureDraft | null = null;
let mockCodeProps: any = null;
let mockBar: any = null;

jest.mock("@/dev/design-fixtures/drafts", () => ({ isDesignDraft: () => true }));
jest.mock("@/backend/capture-jobs", () => ({
  captureQueue: { init: async () => undefined, update: jest.fn(), start: jest.fn(), retry: jest.fn() },
  useCaptureDraft: () => mockDraft,
}));
jest.mock("@/backend/captures", () => ({
  capturesQueryKey: (n: string) => ["captures", n],
  confirmPhoneFallback: jest.fn(),
  startPhoneFallback: jest.fn(),
  readKeptShotList: async () => null,
  useShotList: () => ({ data: mockList, isError: false, isFetching: false, refetch: jest.fn() }),
}));
jest.mock("@/components/capture/camera", () => ({
  placeNow: jest.fn(async () => null),
  recordVideo: jest.fn(),
  recoverLostShot: jest.fn(async () => undefined),
  takePhoto: jest.fn(),
}));
jest.mock("@/components/capture/code", () => ({
  CODE_LENGTH: 6,
  CodeInput: (props: any) => ((mockCodeProps = props), null),
}));
jest.mock("@/components/capture/camera-off", () => ({ CameraOffNotice: () => null }));
jest.mock("@/components/booking/get-help", () => ({ GetHelp: () => null }));
jest.mock("@/context/global-context", () => ({ useGlobalContext: () => ({ userDetails: { username: "design_test" } }) }));
jest.mock("@/lib/theme", () => {
  const { lightColors } = require("@/lib/design-tokens");
  return { useTheme: () => ({ color: lightColors, isDark: false }) };
});
jest.mock("@react-navigation/native", () => ({ useRoute: () => ({ params: mockParams }) }));
jest.mock("@/lib/types", () => ({ useTypedNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => true }) }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("react-query", () => ({ useQueryClient: () => ({ invalidateQueries: jest.fn() }) }));
jest.mock("@/lib/toast", () => ({ toast: { info: jest.fn(), error: jest.fn(), success: jest.fn() } }));
jest.mock("@/lib/haptics", () => ({ commitFeedback: jest.fn(), tapFeedback: jest.fn() }));
jest.mock("expo-image", () => ({ Image: () => null }));
jest.mock("react-native-heroicons/outline", () => new Proxy({}, { get: () => () => null }));
jest.mock("react-native-heroicons/solid", () => new Proxy({}, { get: () => () => null }));
jest.mock("@/components/core", () => {
  const { Pressable, Text: T } = require("react-native");
  return {
    Text: ({ children }: any) => <T>{children}</T>,
    TextField: () => null,
    SubpageHeader: () => null,
    Skeleton: () => null,
    EmptyState: () => null,
    Button: ({ children, onPress, disabled }: any) => (
      <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}>
        <T>{children}</T>
      </Pressable>
    ),
  };
});
jest.mock("@/components/core/non-scrollable-container", () => {
  const { View } = require("react-native");
  return { NonScrollableContainer: ({ children }: any) => <View>{children}</View> };
});
jest.mock("@/components/core/bottom-bar", () => {
  const { View, Text: T } = require("react-native");
  return {
    BottomBar: (props: any) => {
      if (props.primary) mockBar = props;
      return (
        <View>
          {props.children}
          {props.secondary ? <T>{props.secondary.label}</T> : null}
          {props.primary ? <T>{props.primary.label}</T> : null}
        </View>
      );
    },
  };
});
jest.mock("@/components/core/status-pill", () => ({ StatusPill: () => null }));

const mockList = {
  shots: [{ key: "front", label: "Front", hint: "" }],
  video_hint: "",
  included_items: ["Case"],
  video_required: false,
  id_match_required: false,
};
const file = { uri: "file:///design/front.jpg", taken_at: "2026-10-26T11:40:00Z", url: "https://example.invalid/front.jpg" };
const draft: CaptureDraft = {
  id: "RN-1:return:owner",
  number: "RN-1",
  moment: "return",
  side: "owner",
  forOther: true,
  list: mockList,
  shots: { front: file },
  video: null,
  checklist: [{ item: "Case", ticked: true }],
  idMatch: false,
  sealed: true,
  done: true,
  awaitingCode: true,
  error: null,
};
const SEED = { code: "482173", sentTo: "+91 98••• ••410" };

// eslint-disable-next-line import/first
import CaptureScreen from "../capture";

const g = global as any;

async function texts(): Promise<string[]> {
  let renderer: any;
  await act(async () => {
    renderer = TestRenderer.create(<CaptureScreen />);
  });
  return renderer.root
    .findAll((n: any) => typeof n.type === "string" && typeof n.props.children === "string")
    .map((n: any) => n.props.children as string);
}

describe("ENG-432 capture code step", () => {
  const dev = g.__DEV__;
  beforeEach(() => {
    g.__DEV__ = true;
    mockDraft = draft;
    mockCodeProps = null;
    mockBar = null;
    mockParams = { number: "RN-1", moment: "return", role: "customer", forOther: true };
  });
  afterEach(() => {
    g.__DEV__ = dev;
  });

  it("draws Back and Confirm their set in the bar, the confirm held until a code is typed", async () => {
    const shown = await texts();
    expect(shown).toContain("Ask the shop for the code");
    expect(shown.slice(-2)).toEqual(["Back", "Confirm their set"]);
    expect(mockBar.layout).toBe("secondary-primary");
    expect(mockBar.primary.disabled).toBe(true);
    expect(mockCodeProps.initialValue).toBeUndefined();
    expect(shown.some((t) => t.includes("(+91"))).toBe(false);
  });

  it("fills the boxes and the number from the seed", async () => {
    mockParams = { ...mockParams, design: SEED };
    const shown = await texts();
    expect(mockCodeProps.initialValue).toBe("482173");
    expect(mockBar.primary.disabled).toBe(false);
    expect(shown).toContain(
      "We sent a 6-digit code to their phone (+91 98••• ••410). They read it out and you type it here."
    );
  });

  it("ignores the seed with __DEV__ false", async () => {
    mockParams = { ...mockParams, design: SEED };
    g.__DEV__ = false;
    const shown = await texts();
    expect(mockCodeProps.initialValue).toBeUndefined();
    expect(mockBar.primary.disabled).toBe(true);
    expect(shown.some((t) => t.includes("(+91"))).toBe(false);
  });

  it("keeps one Back button when only Renit's desk can finish the record", async () => {
    mockDraft = { ...draft, desk: "dead" };
    const shown = await texts();
    expect(mockBar).toBeNull();
    expect(shown).toContain("Back");
    expect(shown).not.toContain("Confirm their set");
  });
});
