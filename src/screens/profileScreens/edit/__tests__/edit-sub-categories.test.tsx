import { describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { ActivityIndicator, TouchableOpacity } from "react-native";
// No type package for it is installed (it comes with jest-expo); the tests only need create and act.
// @ts-ignore
import TestRenderer, { act } from "react-test-renderer";

// 2095:23240 (ENG-436): the `saving` seed draws "Camera lenses" busy and chevrons on the rest, and a row tapped
// under the seed sends nothing (the save guard holds while a row is busy).
let mockParams: any = {};
const mockUpdate = jest.fn(async () => ({}));
const mockNavigation = { navigate: jest.fn(), goBack: jest.fn() };

jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));
jest.mock("@/context/global-context", () => ({ useGlobalContext: () => ({ theme: "light", categories: [] }) }));
jest.mock("@/backend/profile", () => ({ useProfile: () => ({ updateMyProductDetails: mockUpdate }) }));
jest.mock("@/lib/types", () => ({ useTypedNavigation: () => mockNavigation }));
jest.mock("@react-navigation/native", () => ({
  ...(jest.requireActual("@react-navigation/native") as object),
  useRoute: () => ({ params: mockParams }),
}));
jest.mock("@/components/core/non-scrollable-container", () => ({ NonScrollableContainer: ({ children }: any) => children }));
jest.mock("@/lib/toast", () => ({ toast: { error: jest.fn() } }));
jest.mock("@/lib/save-toast", () => ({ toastSave: jest.fn() }));
jest.mock("react-native-safe-area-context", () => ({
  ...(jest.requireActual("react-native-safe-area-context") as object),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock("@/components/core/use-press-feedback", () => ({
  usePressFeedback: () => ({ onPressIn: () => {}, onPressOut: () => {}, pressStyle: null }),
  useReduceMotion: () => true,
}));
jest.mock("expo-image", () => ({ Image: () => null }));

// eslint-disable-next-line import/first
import EditSubCategories from "../edit-sub-categories";

const SUBS = ["Cameras", "Camera lenses", "Lighting", "Drones", "Gimbals & stabilisers", "Other"].map((title, i) => ({
  id: 700 + i,
  title,
}));

const render = (design?: { saving: string }) => {
  mockParams = {
    name: "ps5-with-fifa-24",
    category: "Photo, video & production",
    subcategories: SUBS,
    categoryId: null,
    pending: null,
    liveItems: { included_items: [], handover_only_items: [] },
    ...(design ? { design } : {}),
  };
  let renderer: any;
  act(() => {
    renderer = TestRenderer.create(<EditSubCategories />);
  });
  return renderer;
};

const rows = (renderer: any) =>
  renderer.root
    .findAllByType(TouchableOpacity)
    .filter((n: any) => n.props.accessibilityState && "busy" in n.props.accessibilityState);

describe("EditSubCategories saving seed", () => {
  it("draws Camera lenses busy, the rest with chevrons, and sends nothing on a tap", async () => {
    const renderer = render({ saving: "Camera lenses" });
    const all = rows(renderer);
    expect(all).toHaveLength(6);
    const busy = all.filter((r: any) => r.props.accessibilityState.busy);
    expect(busy).toHaveLength(1);
    expect(busy[0].findAllByType(ActivityIndicator)).toHaveLength(1);
    expect(renderer.root.findAllByType(ActivityIndicator)).toHaveLength(1);
    expect(JSON.stringify(busy[0].findAll((n: any) => typeof n.props.children === "string").map((n: any) => n.props.children))).toContain("Camera lenses");

    await act(async () => {
      all[0].props.onPress();
    });
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("draws no busy row without the seed", () => {
    const renderer = render();
    expect(rows(renderer).filter((r: any) => r.props.accessibilityState.busy)).toHaveLength(0);
    expect(renderer.root.findAllByType(ActivityIndicator)).toHaveLength(0);
  });
});
