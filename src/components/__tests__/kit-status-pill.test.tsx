import { describe, expect, it, jest } from "@jest/globals";
import { lightColors } from "@/lib/design-tokens";
import React from "react";
import { View } from "react-native";
// No type package for it is installed (it comes with jest-expo); the tests only need create and act.
// @ts-ignore
import TestRenderer, { act } from "react-test-renderer";

jest.mock("@/lib/theme", () => ({ useTheme: () => ({ color: require("@/lib/design-tokens").lightColors, isDark: false }) }));
jest.mock("../core/text", () => {
  const { Text: T } = require("react-native");
  return { Text: ({ children, ...props }: any) => <T {...props}>{children}</T> };
});

// eslint-disable-next-line import/first
import { StatusPill, statusPillColors } from "../core/status-pill";

const pill = (props: any) => {
  let renderer: any;
  act(() => {
    renderer = TestRenderer.create(<StatusPill label="KYC verified" tone="success" {...props} />);
  });
  const row = renderer.root.findAllByType(View)[0];
  return { row, style: Object.assign({}, ...[row.props.style].flat(2).filter(Boolean)) };
};

describe("StatusPill on the 2.1 kit (ENG-426)", () => {
  it("draws each tone in the kit's text/bg pair (figma/00 2073:14380)", () => {
    expect(statusPillColors("neutral", lightColors)).toEqual({ fg: "rgba(0,0,0,0.70)", bg: "#F2F2F2" });
    expect(statusPillColors("success", lightColors)).toEqual({ fg: "#067647", bg: "#ECFDF3" });
    expect(statusPillColors("warning", lightColors)).toEqual({ fg: "#B54708", bg: "#FFFAEB" });
    expect(statusPillColors("danger", lightColors)).toEqual({ fg: "#B42318", bg: "#FEF3F2" });
    expect(statusPillColors("info", lightColors)).toEqual({ fg: "#175CD3", bg: "#EFF8FF" });
  });

  // ENG-459 (2171:31839): an optional icon before the label, 4 from it.
  it("draws an icon before the label, 4 apart", () => {
    const { row, style } = pill({ icon: <View testID="icon" />, style: { alignSelf: "flex-start" } });
    const kids = React.Children.toArray(row.props.children) as any[];
    expect(kids).toHaveLength(2);
    expect(kids[0].props.testID).toBe("icon");
    expect(kids[1].props.children).toBe("KYC verified");
    expect(style).toMatchObject({ gap: 4, minHeight: 24, paddingHorizontal: 10, backgroundColor: "#ECFDF3", alignSelf: "flex-start" });
  });

  it("without an icon is unchanged: the label alone, no gap", () => {
    const { row, style } = pill({});
    expect(React.Children.toArray(row.props.children)).toHaveLength(1);
    expect(style.gap).toBeUndefined();
  });
});
