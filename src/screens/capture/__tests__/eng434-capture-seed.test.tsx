import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { ScrollView } from "react-native";
// @ts-ignore no type package (comes with jest-expo)
import TestRenderer, { act } from "react-test-renderer";
import type { CaptureDraft } from "@/lib/capture";

// ENG-434 plan §1.1: the capture screen's dev seeds. `design.scrollY` scrolls the body for a crop only when seeded and
// only in a dev build; a design fixture's seeded record (drafts.ts) never asks for the place, so no location prompt
// covers the frame, while a real record still does as its walk begins.
let mockParams: any;
let mockDraft: CaptureDraft | null = null;
const mockPlaceNow = jest.fn(async () => null);
let mockSeededIds: string[] = [];

jest.mock("@/dev/design-fixtures/drafts", () => ({ isDesignDraft: (id: string) => mockSeededIds.includes(id) }));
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
  placeNow: () => mockPlaceNow(),
  recordVideo: jest.fn(),
  recoverLostShot: jest.fn(async () => undefined),
  takePhoto: jest.fn(),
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
  const { Pressable, Text: T, View: V } = require("react-native");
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
  const { View } = require("react-native");
  return { BottomBar: ({ children }: any) => <View>{children}</View> };
});
jest.mock("@/components/core/status-pill", () => ({ StatusPill: () => null }));

const mockList = {
  shots: [{ key: "front", label: "Front", hint: "" }],
  video_hint: "",
  included_items: ["Case"],
  id_match_required: true,
};
const file = { uri: "file:///design/front.jpg", taken_at: "2026-11-23T05:40:00Z", url: null };
const draft: CaptureDraft = {
  id: "RN-1:handover:owner",
  number: "RN-1",
  moment: "handover",
  side: "owner",
  forOther: false,
  list: mockList,
  shots: { front: file },
  video: { ...file, uri: "file:///design/v.mp4", seconds: 14, bytes: 1 },
  checklist: [{ item: "Case", ticked: true }],
  idMatch: false,
  sealed: false,
  done: false,
  awaitingCode: false,
  error: null,
};

// eslint-disable-next-line import/first
import CaptureScreen from "../capture";

const g = global as any;

async function mount() {
  let renderer: any;
  await act(async () => {
    renderer = TestRenderer.create(<CaptureScreen />);
  });
  return renderer;
}
const scroll = (renderer: any) => renderer.root.findByType(ScrollView);

describe("ENG-434 capture seeds", () => {
  const dev = g.__DEV__;
  beforeEach(() => {
    g.__DEV__ = true;
    mockPlaceNow.mockClear();
    mockSeededIds = [];
    mockDraft = draft;
    mockParams = { number: "RN-1", moment: "handover", role: "owner", id_match: true, id_match_name: "Kabir Arora" };
  });
  afterEach(() => {
    g.__DEV__ = dev;
  });

  it("asks for the place as a real record's walk begins, never for a design fixture's seeded one", async () => {
    await mount();
    expect(mockPlaceNow).toHaveBeenCalledTimes(1);
    mockPlaceNow.mockClear();
    mockSeededIds = [draft.id];
    await mount();
    expect(mockPlaceNow).not.toHaveBeenCalled();
    // Two mounts: 5 s is too tight when the whole suite runs in parallel.
  }, 20000);

  it("draws the shop's checklist: the used-up heading is a header, and the ID line ends the body", async () => {
    mockSeededIds = [draft.id];
    mockDraft = { ...draft, list: { ...mockList, handover_only_items: ["Wipes"] }, checklist: [...draft.checklist, { item: "Wipes", ticked: true }] };
    const renderer = await mount();
    const texts = renderer.root.findAll((n: any) => typeof n.type === "string" && typeof n.props.children === "string").map((n: any) => n.props.children);
    expect(texts).toContain("Used up, not returned");
    // The body's last line, once, right before the bar's Done.
    expect(texts.slice(-2)).toEqual(["Tick the ID check to finish.", "Done"]);
    expect(texts.filter((t: string) => t === "Tick the ID check to finish.")).toHaveLength(1);
  });

  it("scrolls the checklist to a seeded offset", async () => {
    mockSeededIds = [draft.id];
    mockParams = { ...mockParams, design: { scrollY: 256 } };
    const raf = jest.spyOn(global, "requestAnimationFrame").mockImplementation((cb: any) => (cb(0), 0));
    const renderer = await mount();
    const view = scroll(renderer);
    const scrollTo = jest.fn();
    view.instance.scrollTo = scrollTo;
    act(() => view.props.onContentSizeChange(390, 1000));
    expect(scrollTo).toHaveBeenCalledWith({ y: 256, animated: false });
    raf.mockRestore();
  });

  it("does not scroll without a seed, or with __DEV__ false", async () => {
    mockSeededIds = [draft.id];
    expect(scroll(await mount()).props.onContentSizeChange).toBeUndefined();
    mockParams = { ...mockParams, design: { scrollY: 256 } };
    g.__DEV__ = false;
    expect(scroll(await mount()).props.onContentSizeChange).toBeUndefined();
  });
});
