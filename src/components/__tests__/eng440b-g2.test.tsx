import { afterEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { StyleSheet } from "react-native";
// No type package for it is installed (it comes with jest-expo); the tests only need create and act.
// @ts-ignore
import TestRenderer, { act } from "react-test-renderer";

// ENG-440-B G2: PhotoRow `layout="r5"` (09 2095:23918, 2097:28524) next to the unchanged `row` and `grid`, and the
// customer's What's included (06 2090:20802) next to the unchanged shop list. The screens passing r5 / padded only on
// the 09 side are checked in screens/booking/__tests__/eng434-report-claim-seed.test.tsx.

jest.mock("@/backend/capture-jobs", () => ({ discardFiles: jest.fn() }));
jest.mock("@/backend/captures", () => ({ uploadCaptureFile: jest.fn() }));
jest.mock("@/components/capture/camera", () => ({ takePhoto: jest.fn() }));
jest.mock("@/components/capture/camera-off", () => ({ CameraOffNotice: () => null }));
jest.mock("@/lib/haptics", () => ({ tapFeedback: jest.fn() }));
jest.mock("@/lib/theme", () => {
  const { lightColors } = require("@/lib/design-tokens");
  return { useTheme: () => ({ color: lightColors, isDark: false }) };
});
jest.mock("expo-image", () => {
  const { View } = require("react-native");
  return { Image: (props: any) => <View testID="thumb" {...props} /> };
});
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));
jest.mock("@/context/global-context", () => ({ useGlobalContext: () => ({ theme: "light", categories: [] }) }));
jest.mock("@gorhom/bottom-sheet", () => ({ BottomSheetFlatList: () => null, BottomSheetTextInput: () => null }));

// eslint-disable-next-line import/first
import { PhotoRow } from "@/components/handover/photo-row";
// eslint-disable-next-line import/first
import { IncludedList } from "@/components/capture/sets";
// eslint-disable-next-line import/first
import { CheckBox } from "@/components/core/checkbox";
// eslint-disable-next-line import/first
import { lightColors } from "@/lib/design-tokens";

let mounted: any[] = [];
const render = (el: React.ReactElement) => {
  let r: any;
  act(() => {
    r = TestRenderer.create(el);
  });
  mounted.push(r);
  return r;
};
afterEach(() => {
  mounted.forEach((r) => act(() => r.unmount()));
  mounted = [];
});
const flat = (n: any) => StyleSheet.flatten(n.props.style) ?? {};
const photos = [{ uri: "file:///a.jpg", url: null }];
const addRow = (r: any, label: string) =>
  r.root.find((n: any) => n.props.accessibilityLabel === label && n.props.accessibilityRole === "button" && n.props.style);

describe("PhotoRow", () => {
  it("r5: 72 r8 thumbs, the add row 12 under them, dashed brandPanelLine, p16, SemiBold 14/20", () => {
    const r = render(<PhotoRow photos={photos} onChange={() => undefined} addLabel="Take it again" layout="r5" />);
    const thumb = flat(r.root.findByProps({ testID: "thumb" }));
    expect([thumb.width, thumb.height, thumb.borderRadius]).toEqual([72, 72, 8]);
    const add = flat(addRow(r, "Take it again"));
    expect(add).toMatchObject({ minHeight: 52, borderRadius: 12, borderWidth: 1, borderStyle: "dashed", borderColor: lightColors.brandPanelLine, paddingHorizontal: 16, gap: 8 });
    expect(flat(r.root.children[0])).toMatchObject({ gap: 12 });
    const label = r.root.findAll((n: any) => n.type === "Text" && n.props.children === "Take it again")[0];
    expect(flat(label)).toMatchObject({ fontSize: 14, lineHeight: 20 });
  });

  it("row (07) is unchanged: 56 r12 thumbs, 8 apart, dashed line edge, 16/24", () => {
    const r = render(<PhotoRow photos={photos} onChange={() => undefined} addLabel="Add another photo" />);
    const thumb = flat(r.root.findByProps({ testID: "thumb" }));
    expect([thumb.width, thumb.borderRadius]).toEqual([56, 12]);
    const add = flat(addRow(r, "Add another photo"));
    expect(add).toMatchObject({ minHeight: 52, borderColor: lightColors.line, borderStyle: "dashed" });
    expect(add.paddingHorizontal).toBeUndefined();
    expect(flat(r.root.children[0])).toMatchObject({ gap: 8 });
  });

  it("grid (06) is unchanged: 78 tiles and the add tile among them", () => {
    const r = render(<PhotoRow photos={photos} onChange={() => undefined} addLabel="Take a photo" layout="grid" />);
    expect(flat(r.root.findByProps({ testID: "thumb" })).width).toBe(78);
    expect(flat(addRow(r, "Take a photo"))).toMatchObject({ width: 78, height: 78, borderColor: lightColors.brandPanelLine });
  });
});

describe("IncludedList", () => {
  const rows = [
    { item: "Bluetooth speaker", ticked: true, note: null },
    { item: "Carry strap", ticked: true, note: "Not ticked by the shop" },
    { item: "Remote", ticked: false, note: null },
  ] as any;

  it("default (06 2090:20802): no card, rows 12 apart, an inert kit CheckBox 24, the note Medium in warning", () => {
    const r = render(<IncludedList rows={rows} />);
    const boxes = r.root.findAllByType(CheckBox);
    expect(boxes.map((b: any) => [b.props.checked, b.props.size])).toEqual([[true, 24], [true, 24], [false, 24]]);
    // Not pressable and not read out on its own: the row is the accessible element.
    const wrap = r.root.findAll((n: any) => typeof n.type === "string" && n.props.pointerEvents === "none");
    expect(wrap).toHaveLength(3);
    wrap.forEach((w: any) => expect(w.props.importantForAccessibility).toBe("no-hide-descendants"));
    const row = r.root.find((n: any) => typeof n.type === "string" && n.props.accessible && n.props.accessibilityLabel?.startsWith("Carry strap"));
    expect(row.props.accessibilityLabel).toBe("Carry strap: ticked. Not ticked by the shop");
    expect(flat(row)).toMatchObject({ flexDirection: "row", alignItems: "flex-start", gap: 12 });
    expect(flat(row.parent)).toMatchObject({ gap: 12 });
    const note = r.root.findAll((n: any) => n.type === "Text" && n.props.children === "Not ticked by the shop")[0];
    expect(flat(note).color).toBe(lightColors.warning);
    // No Panel edge anywhere.
    expect(r.root.findAll((n: any) => typeof n.type === "string" && flat(n).borderWidth === 1)).toHaveLength(0);
  });

  it("shop (09) is unchanged: no CheckBox, 48 rows with a line between", () => {
    const r = render(<IncludedList rows={rows} variant="shop" />);
    expect(r.root.findAll((n: any) => n.props.accessibilityRole === "checkbox")).toHaveLength(0);
    const row = r.root.find((n: any) => typeof n.type === "string" && n.props.accessible && n.props.accessibilityLabel?.startsWith("Carry strap"));
    expect(flat(row)).toMatchObject({ minHeight: 48, borderTopWidth: 1, borderTopColor: lightColors.line });
  });
});
