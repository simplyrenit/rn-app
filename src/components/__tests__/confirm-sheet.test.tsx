import { describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { Text as RNText } from "react-native";
// No type package for it is installed (it comes with jest-expo); the tests only need create and act.
// @ts-ignore
import TestRenderer, { act } from "react-test-renderer";
import type { BottomSheetModal } from "@gorhom/bottom-sheet";

// 2094:23806 (archive confirm) and 2094:23925 (archive blocked by an open booking): the `blocked` kit change.

jest.mock("@/context/global-context", () => ({ useGlobalContext: () => ({ theme: "light" }) }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock("@/components/core/custom-bottom-sheet-modal", () => {
  const R = require("react");
  const { View } = require("react-native");
  const Sheet = R.forwardRef((props: any, ref: any) => {
    const [open, setOpen] = R.useState(false);
    R.useImperativeHandle(ref, () => ({ present: () => setOpen(true), dismiss: () => setOpen(false) }));
    return open ? (
      <View testID="sheet" {...({ snapPoints: props.snapPoints } as any)}>
        {props.children}
      </View>
    ) : null;
  });
  return { __esModule: true, default: Sheet };
});
jest.mock("@/components/core/text", () => {
  const { Text } = require("react-native");
  return { Text: (props: any) => <Text {...props} /> };
});
jest.mock("@/components/core/button", () => {
  const { Pressable, Text } = require("react-native");
  return {
    Button: ({ children, ...props }: any) => (
      <Pressable accessibilityRole="button" {...props}>
        <Text>{children}</Text>
      </Pressable>
    ),
  };
});
jest.mock("@/components/core/sheet-header", () => {
  const { Text } = require("react-native");
  return { SheetHeader: (props: any) => <Text>{props.title}</Text> };
});
jest.mock("@/components/booking/parts", () => {
  const { Text } = require("react-native");
  return { Notice: (props: any) => <Text testID={`notice-${props.tone}`}>{props.children}</Text> };
});

// eslint-disable-next-line import/first
import { ConfirmSheet, confirmSheetHeight } from "../core/confirm-sheet";
// eslint-disable-next-line import/first
import { Button } from "../core/button";

const BODY =
  "Archiving takes this product out of search and out of My products. We keep it on record. You can’t archive a product while a booking on it is still open.";
const BLOCKED = "Booking RN-24831 is still open. Archive this product once it is over.";

const layout = (lines: number) => ({ nativeEvent: { lines: Array.from({ length: lines }, () => ({})) } });

function mount(blocked?: string) {
  const ref = React.createRef<BottomSheetModal>();
  const onConfirm = jest.fn();
  let renderer: any;
  act(() => {
    renderer = TestRenderer.create(
      <ConfirmSheet
        ref={ref}
        title="Archive product"
        body={BODY}
        confirmLabel="Archive product"
        tone="danger"
        onConfirm={onConfirm}
        blocked={blocked}
      />
    );
  });
  const root = renderer.root;
  // The measuring copy, in order: title, body, blocked.
  const measuring = root.findAllByType(RNText).filter((node: any) => node.props.onTextLayout);
  act(() => {
    [1, 3, 2].slice(0, measuring.length).forEach((lines, i) => measuring[i].props.onTextLayout(layout(lines)));
  });
  act(() => ref.current?.present());
  return { root, onConfirm };
}

describe("ConfirmSheet blocked (kit change, 2094:23925)", () => {
  it("sizes 23806 at 265 and 23925 at 353 (the frames' 286 / 374 less the 21 home strip)", () => {
    expect(confirmSheetHeight(1, 3)).toBe(265);
    expect(confirmSheetHeight(1, 3, 2)).toBe(353);
    // Existing two-argument callers are unchanged.
    expect(confirmSheetHeight(1, 2)).toBe(245);
  });

  it("draws the danger Notice under the body, disables the confirm, and measures the Notice at 278", () => {
    const { root } = mount(BLOCKED);
    const sheet = root.findAllByProps({ testID: "sheet" }).find((node: any) => node.props.snapPoints);
    expect(sheet.props.snapPoints).toEqual([353]);
    expect(root.findAllByProps({ testID: "notice-danger" })[0].props.children).toBe(BLOCKED);
    const confirm = root.findAllByType(Button).find((node: any) => node.props.children === "Archive product");
    expect(confirm.props.disabled).toBe(true);
    const measuringBlocked = root
      .findAllByType(RNText)
      .find((node: any) => node.props.onTextLayout && node.props.children === BLOCKED);
    // The window less 2 × 24 gutter less the 64 inset: 278 on a 390 phone (jest's window is 750).
    expect(measuringBlocked.props.style).toEqual({ width: 750 - 48 - 64 });
  });

  it("without blocked: no Notice, a live confirm, 265", () => {
    const { root } = mount();
    const sheet = root.findAllByProps({ testID: "sheet" }).find((node: any) => node.props.snapPoints);
    expect(sheet.props.snapPoints).toEqual([265]);
    expect(root.findAllByProps({ testID: "notice-danger" })).toHaveLength(0);
    const confirm = root.findAllByType(Button).find((node: any) => node.props.children === "Archive product");
    expect(confirm.props.disabled).toBe(false);
  });
});

describe('ConfirmSheet footer="sheet" (07 2089:34057, the report-confirm sheets)', () => {
  const REPORT = "Renit gets your words and photos now. A report can't be taken back, and the item has to go back before any refund.";

  it("sizes 34057 at 278 (the frame's 299 less the 21 home strip); the other looks are unchanged", () => {
    expect(confirmSheetHeight(1, 3, 0, "sheet")).toBe(278);
    expect(confirmSheetHeight(1, 3)).toBe(265);
    expect(confirmSheetHeight(1, 3, 0)).toBe(265);
  });

  it("draws the kit Sheet footer: the Primary confirm and a Cancel link, no ghost Cancel button", () => {
    const ref = React.createRef<BottomSheetModal>();
    const onConfirm = jest.fn();
    let renderer: any;
    act(() => {
      renderer = TestRenderer.create(
        <ConfirmSheet
          ref={ref}
          title="Send this report to Renit?"
          body={REPORT}
          confirmLabel="Send to Renit"
          footer="sheet"
          onConfirm={onConfirm}
        />
      );
    });
    const root = renderer.root;
    const measuring = root.findAllByType(RNText).filter((node: any) => node.props.onTextLayout);
    act(() => {
      measuring[0].props.onTextLayout(layout(1));
      measuring[1].props.onTextLayout(layout(3));
    });
    act(() => ref.current?.present());
    const sheet = root.findAllByProps({ testID: "sheet" }).find((node: any) => node.props.snapPoints);
    expect(sheet.props.snapPoints).toEqual([278]);
    const buttons = root.findAllByType(Button);
    expect(buttons.map((node: any) => node.props.children)).toEqual(["Send to Renit"]);
    expect(buttons[0].props.variant).toBe("primary");
    act(() => buttons[0].props.onPress());
    expect(onConfirm).toHaveBeenCalledTimes(1);
    const cancel = root.findAll((node: any) => node.props.accessibilityLabel === "Cancel" && typeof node.props.onPress === "function");
    expect(cancel.length).toBeGreaterThan(0);
    act(() => cancel[0].props.onPress());
    expect(root.findAllByProps({ testID: "sheet" })).toHaveLength(0);
  });
});
