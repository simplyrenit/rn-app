import { describe, expect, it, jest } from "@jest/globals";
import React from "react";
// No type package for it is installed (it comes with jest-expo); the tests only need create and act.
// @ts-ignore
import TestRenderer, { act } from "react-test-renderer";

// ENG-474: the resume sheet grows with its title, and the Specs card drops "Loading specs" once loaded.
const mockSnapPoints = jest.fn();
jest.mock("@/components/core/custom-bottom-sheet-modal", () => {
  const React = require("react");
  return {
    __esModule: true,
    default: React.forwardRef(({ children, snapPoints }: any, _ref: any) => {
      mockSnapPoints(snapPoints);
      return children;
    }),
  };
});
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ bottom: 24, top: 0 }) }));
jest.mock("@/lib/theme", () => {
  const { lightColors } = require("@/lib/design-tokens");
  return { useTheme: () => ({ color: lightColors, isDark: false }) };
});
jest.mock("@gorhom/bottom-sheet", () => ({ BottomSheetModal: () => null, BottomSheetScrollView: () => null, BottomSheetTextInput: () => null }));
jest.mock("react-native-heroicons/outline", () => ({ CameraIcon: () => null, PhotoIcon: () => null, MagnifyingGlassIcon: () => null }));
jest.mock("react-native-heroicons/mini", () => ({ ChevronRightIcon: () => null }));
jest.mock("@/components/list-flow/option-row", () => ({ OPTION_HEIGHT: 48, OptionRow: () => null }));
jest.mock("@/components/core", () => {
  const { Text: T, View } = require("react-native");
  return {
    Text: ({ children }: any) => <T>{children}</T>,
    SheetHeader: ({ title }: any) => <T>{title}</T>,
    SheetFooter: () => null,
    FieldShell: ({ children }: any) => <View>{children}</View>,
    Skeleton: () => null,
    StatusPill: () => null,
    usePressFeedback: () => ({ onPressIn: undefined, onPressOut: undefined, pressStyle: undefined }),
  };
});

// eslint-disable-next-line import/first
import { ResumeDraftSheet } from "../sheets";
// eslint-disable-next-line import/first
import { SpecsCard } from "../specs-card";

describe("ResumeDraftSheet (ENG-474)", () => {
  it("is the handle, the measured header and the 121 under it: the frame's 194 for one line", () => {
    let r: any;
    act(() => {
      r = TestRenderer.create(
        <ResumeDraftSheet title="Marble Bust" onContinue={jest.fn()} onDiscard={jest.fn()} onDismiss={jest.fn()} />
      );
    });
    // Before layout: the one-line header (52), so the frame's 194 plus the inset.
    expect(mockSnapPoints.mock.calls.pop()).toEqual([[194 + 24]]);

    const header = r.root.find((n: any) => typeof n.props.onLayout === "function");
    // Three lines of the 18/24 section title: 80.
    act(() => header.props.onLayout({ nativeEvent: { layout: { height: 80 } } }));
    expect(mockSnapPoints.mock.calls.pop()).toEqual([[21 + 80 + 121 + 24]]);

    act(() => header.props.onLayout({ nativeEvent: { layout: { height: 40 } } }));
    expect(mockSnapPoints.mock.calls.pop()).toEqual([[194 + 24]]);
  });
});

describe("SpecsCard (ENG-474)", () => {
  const spec = { key: "brand", label: "Brand", type: "enum", facet: "default", options: ["Sony"], value: "Sony", status: "filled" } as any;
  const labelled = (r: any) => r.root.findAll((n: any) => n.props.accessibilityLabel === "Loading specs");

  it("drops the loading label once the specs are in", () => {
    let r: any;
    act(() => {
      r = TestRenderer.create(<SpecsCard specs={[]} loading onPressSpec={jest.fn()} />);
    });
    expect(labelled(r).length).toBeGreaterThan(0);
    // The card's box: a new instance once loaded, not the old one relabelled (Android keeps a stale label then).
    const box = (x: any) => x.root.find((n: any) => typeof n.type === "string" && n.props.style?.overflow === "hidden");
    const loading = box(r);
    act(() => r.update(<SpecsCard specs={[spec]} loading={false} onPressSpec={jest.fn()} />));
    expect(labelled(r)).toHaveLength(0);
    expect(box(r)).not.toBe(loading);
  });
});
