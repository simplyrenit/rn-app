import { describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { StyleSheet, Text } from "react-native";
// No type package for it is installed (it comes with jest-expo); the tests only need create and act.
// @ts-ignore
import TestRenderer, { act } from "react-test-renderer";

jest.mock("@/lib/theme", () => {
  const { lightColors } = require("@/lib/design-tokens");
  return { useTheme: () => ({ color: lightColors, isDark: false }) };
});
// The frames are 390 wide; jest-expo's window is not.
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 3, fontScale: 1 }),
}));
// Named stubs, so the test can tell which icon set drew the glyph.
jest.mock("react-native-heroicons/outline", () => ({ XCircleIcon: "OutlineXCircleIcon" }));
jest.mock("react-native-heroicons/solid", () => ({
  CheckCircleIcon: "SolidCheckCircleIcon",
  ExclamationTriangleIcon: "SolidExclamationTriangleIcon",
  InformationCircleIcon: "SolidInformationCircleIcon",
  CheckIcon: "SolidCheckIcon",
}));

// eslint-disable-next-line import/first
import { ToastBody } from "../core/toast";

const render = (el: React.ReactElement) => {
  let renderer: any;
  act(() => {
    renderer = TestRenderer.create(el);
  });
  return renderer;
};
const shell = (renderer: any) => StyleSheet.flatten(renderer.toJSON().props.style);
const tile = (renderer: any) => StyleSheet.flatten(renderer.toJSON().children[0].props.style);
const textStyle = (renderer: any) => StyleSheet.flatten(renderer.root.findAllByType(Text)[0].props.style);

describe("ToastBody on the 2.1 frames (ENG-439)", () => {
  it("draws the error toast of 2097:31861", () => {
    const r = render(<ToastBody text1="Couldn’t send your report" props={{ severity: "error" }} />);
    const s = shell(r);
    expect(s).toMatchObject({
      width: 342,
      borderRadius: 12,
      borderWidth: 1,
      borderTopColor: "#E6E6E6",
      borderRightColor: "#E6E6E6",
      borderBottomColor: "#E6E6E6",
      borderLeftWidth: 4,
      borderLeftColor: "#D92D20",
      backgroundColor: "#FFFFFF",
      gap: 10,
      shadowColor: "#000000",
      shadowOpacity: 0.08,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 4 },
    });
    // Android drops borderLeftColor when borderColor is set on a rounded view: the bar must stay per side.
    expect(s.borderColor).toBeUndefined();
    expect(s.padding).toBe(14);
    // The tile sits at x 19 in the frame: 1pt edge + 18, here the 4pt bar + 15.
    expect((s.borderLeftWidth as number) + (s.paddingLeft as number)).toBe(19);

    expect(tile(r)).toMatchObject({ width: 28, height: 28, borderRadius: 8, backgroundColor: "#FEF3F2" });
    const icon = r.root.findByType("OutlineXCircleIcon" as any);
    expect(icon.props).toMatchObject({ size: 18, color: "#D92D20" });

    expect(r.root.findAllByType(Text).map((t: any) => t.props.children)).toEqual(["Couldn’t send your report"]);
    expect(textStyle(r)).toMatchObject({ fontSize: 16, lineHeight: 24 });
  });

  it("draws the simple success toast of 2097:32179", () => {
    const r = render(<ToastBody text1="Your feedback has been sent" props={{ severity: "success" }} />);
    const s = shell(r);
    expect(s).toMatchObject({
      width: 342,
      padding: 8,
      gap: 8,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: "#CAC8F7",
      backgroundColor: "#EDEDFC",
    });
    // The frame draws no shadow on the success pill.
    expect(s.shadowOpacity).toBeUndefined();
    expect(tile(r)).toMatchObject({ width: 36, height: 36, borderRadius: 8, backgroundColor: "#635BE8" });
    expect(r.root.findByType("SolidCheckIcon" as any).props).toMatchObject({ size: 24 });
    expect(textStyle(r)).toMatchObject({ fontSize: 16, lineHeight: 24 });
  });

  it("gives the unframed severities the same shell with their own icons", () => {
    const r = render(<ToastBody text1="Heads up" props={{ severity: "warning" }} />);
    expect(shell(r)).toMatchObject({ width: 342, borderRadius: 12, shadowRadius: 8 });
    expect(r.root.findAllByType("SolidExclamationTriangleIcon" as any)).toHaveLength(1);
  });
});
