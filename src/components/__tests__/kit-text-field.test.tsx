import { describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { TextInput } from "react-native";
// No type package for it is installed (it comes with jest-expo); the tests only need create and act.
// @ts-ignore
import TestRenderer, { act } from "react-test-renderer";

jest.mock("@/lib/theme", () => ({ useTheme: () => ({ color: require("@/lib/design-tokens").lightColors, isDark: false }) }));
// jest's react-native reports the system text size as 2; the frames are drawn at 1.
let mockFontScale = 1;
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 3, fontScale: mockFontScale }),
}));
jest.mock("../core/text", () => {
  const { Text: T } = require("react-native");
  return { Text: ({ children, ...props }: any) => <T {...props}>{children}</T> };
});

// eslint-disable-next-line import/first
import { TextField } from "../core/field";

const PLACEHOLDER = "e.g. Update the console before the first game";

const field = (props: any) => {
  let renderer: any;
  act(() => {
    renderer = TestRenderer.create(<TextField label="Usage tips · optional" placeholder={PLACEHOLDER} {...props} />);
  });
  const input = renderer.root.findByType(TextInput);
  const style = Object.assign({}, ...[input.props.style].flat(3).filter(Boolean));
  const drawn = renderer.root.findAll(
    (n: any) => typeof n.type === "string" && n.props.numberOfLines === 1 && n.props.children === PLACEHOLDER
  );
  return { renderer, input, style, drawn };
};

describe("TextField grow (2083:14692, 2168:31080, 2168:31313 Usage tips)", () => {
  it("leaves a plain multiline field as it was: 76 min, padding 10, its own placeholder", () => {
    const { input, style, drawn } = field({ multiline: true, value: "" });
    expect(style).toMatchObject({ minHeight: 76, paddingVertical: 10 });
    expect(style.height).toBeUndefined();
    expect(input.props.placeholder).toBe(PLACEHOLDER);
    expect(drawn).toHaveLength(0);
  });

  it("starts at the one-line 48, caps at five lines, and lays its line at 12.92 so the glyphs sit as the frame's", () => {
    const { renderer, input, style } = field({ multiline: true, grow: true, value: "" });
    expect(style.height).toBe(48);
    expect(style.paddingVertical).toBeCloseTo((48 - 2 - 20.16) / 2);
    expect(style.includeFontPadding).toBe(false);
    const heightAfter = (contentHeight: number) => {
      act(() => input.props.onContentSizeChange({ nativeEvent: { contentSize: { width: 300, height: contentHeight } } }));
      const next = renderer.root.findByType(TextInput);
      return Object.assign({}, ...[next.props.style].flat(3).filter(Boolean)).height;
    };
    // iOS reports the text alone (jest runs as iOS): three 20.16 lines.
    expect(heightAfter(60.5)).toBeCloseTo(48 + 2 * 20.16);
    expect(heightAfter(20.3)).toBe(48);
    // Ten lines stop at five.
    expect(heightAfter(201.6)).toBeCloseTo(48 + 4 * 20.16);
  });

  it("scales the line with the system text size, so a large-text line is not cut off", () => {
    mockFontScale = 1.3;
    try {
      const { renderer, input, style } = field({ multiline: true, grow: true, value: "" });
      // One line at 1.3 still rounds to one line, and the box grows by the extra 0.3 × 20.16.
      expect(style.height).toBeCloseTo(48 + 0.3 * 20.16);
      act(() => input.props.onContentSizeChange({ nativeEvent: { contentSize: { width: 300, height: 3 * 26.2 } } }));
      const next = Object.assign({}, ...[renderer.root.findByType(TextInput).props.style].flat(3).filter(Boolean));
      expect(next.height).toBeCloseTo(48 - 20.16 + 3 * 1.3 * 20.16);
    } finally {
      mockFontScale = 1;
    }
  });

  it("draws the empty field's placeholder as one line, keeps it spoken, and drops it once there is text", () => {
    const empty = field({ multiline: true, grow: true, value: "" });
    expect(empty.input.props.placeholder).toBeUndefined();
    expect(empty.input.props.accessibilityHint).toBe(PLACEHOLDER);
    expect(empty.drawn).toHaveLength(1);
    // The kit's Value is 16/24: `text-md` (16), not `text-base` (18, Body Large).
    expect(empty.drawn[0].props).toMatchObject({ fontSize: "text-md", lineHeight: 24 });
    expect(field({ multiline: true, grow: true, value: "Charge it first" }).drawn).toHaveLength(0);
  });

  it("keeps the text still on focus: the 1.5 border takes its half point from the padding", () => {
    const { renderer, input } = field({ multiline: true, grow: true, value: "" });
    act(() => input.props.onFocus({}));
    const focused = renderer.root.findByType(TextInput);
    const style = Object.assign({}, ...[focused.props.style].flat(3).filter(Boolean));
    expect(style.borderWidth + style.paddingVertical).toBeCloseTo(1 + (48 - 2 - 20.16) / 2);
  });

  it("ignores grow on a one-line field", () => {
    const { style, input } = field({ grow: true, value: "" });
    expect(style).toMatchObject({ minHeight: 48, paddingVertical: 8 });
    expect(input.props.placeholder).toBe(PLACEHOLDER);
  });
});
