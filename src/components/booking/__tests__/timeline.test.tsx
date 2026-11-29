import { describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { Text } from "react-native";
// @ts-ignore: no type package for it (it comes with jest-expo); the test only needs create.
import TestRenderer from "react-test-renderer";

// ENG-430: a row with an empty `when` is the kit step with its Time line hidden (05 2089:24858), and Confirming's ring
// step keeps reading out "now" through `a11yState`.
jest.mock("@/lib/theme", () => {
  const { lightColors } = require("@/lib/design-tokens");
  return { useTheme: () => ({ color: lightColors, isDark: false }) };
});
jest.mock("@/components/core", () => {
  const { Text: RNText } = require("react-native");
  return { Text: ({ children }: any) => <RNText>{children}</RNText> };
});
jest.mock("react-native-heroicons/solid", () => ({ CheckIcon: () => null }));

// eslint-disable-next-line import/first
import { Timeline } from "../timeline";

const labels = (renderer: any) =>
  renderer.root.findAll((n: any) => typeof n.type === "string" && typeof n.props.accessibilityLabel === "string").map((n: any) => n.props.accessibilityLabel);
const texts = (renderer: any) => renderer.root.findAllByType(Text).map((n: any) => n.props.children);

describe("Timeline", () => {
  it("an empty when draws no line and reads no empty part", () => {
    const renderer = TestRenderer.create(
      <Timeline
        rows={[
          { label: "Ringing the owner", when: "", state: "next" },
          { label: "Calling the owner", when: "", state: "todo" },
        ]}
      />
    );
    expect(texts(renderer)).toEqual(["Ringing the owner", "Calling the owner"]);
    expect(labels(renderer)).toEqual(["Ringing the owner, next", "Calling the owner"]);
  });

  it("a11yState replaces the read-out state", () => {
    const renderer = TestRenderer.create(
      <Timeline rows={[{ label: "Calling the owner", when: "Renit is phoning the shop for you.", state: "next", a11yState: "now" }]} />
    );
    expect(labels(renderer)).toEqual(["Calling the owner, Renit is phoning the shop for you., now"]);
  });

  it("other callers keep their when and suffix", () => {
    const renderer = TestRenderer.create(<Timeline rows={[{ label: "Booked", when: "Thu 22 Oct, 4:50 pm", state: "done" }]} />);
    expect(texts(renderer)).toEqual(["Booked", "Thu 22 Oct, 4:50 pm"]);
    expect(labels(renderer)).toEqual(["Booked, Thu 22 Oct, 4:50 pm, done"]);
  });
});
