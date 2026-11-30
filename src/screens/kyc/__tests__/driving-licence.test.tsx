import { afterEach, expect, it, jest } from "@jest/globals";
import React from "react";
import { Text } from "react-native";
// No type package for it is installed (it comes with jest-expo); the tests only need create and act.
// @ts-ignore
import TestRenderer, { act } from "react-test-renderer";

// ENG-470 in the kit bar: a licence check in its last 30 days offers Check again (the form) over Done.
let mockDl: any = null;
const mockGoBack = jest.fn();
jest.mock("@/backend/kyc", () => ({
  useKycStatus: () => ({ data: { kyc_status: "verified", driving_licence: mockDl } }),
  useSubmitDrivingLicence: () => jest.fn(),
}));
jest.mock("react-query", () => ({ useQueryClient: () => ({ invalidateQueries: jest.fn() }) }));
jest.mock("@react-navigation/native", () => ({ useRoute: () => ({ params: { source: "booking" } }), StackActions: {} }));
jest.mock("@/lib/types", () => ({ useTypedNavigation: () => ({ goBack: mockGoBack }) }));
jest.mock("@/lib/toast", () => ({ toast: { info: jest.fn(), error: jest.fn() } }));
jest.mock("@/lib/haptics", () => ({ errorFeedback: jest.fn() }));
jest.mock("@/components/core/non-scrollable-container", () => ({ NonScrollableContainer: ({ children }: any) => children }));
jest.mock("@/components/core/checkbox", () => ({ CheckBox: () => null }));
jest.mock("@/components/kyc/kyc-chip", () => ({ KycChip: () => null }));
jest.mock("@/components/booking/parts", () => ({ Notice: ({ children }: any) => children }));
jest.mock("@/components/core", () => {
  const { Text: T, View: V } = require("react-native");
  const { createElement: h } = require("react");
  return {
    Text: ({ children }: any) => h(T, null, children),
    SubpageHeader: () => null,
    EmptyState: () => null,
    TextField: ({ label }: any) => h(T, null, label),
    Button: ({ children }: any) => h(T, null, children),
    BottomBar: (props: any) => h(V, { testID: "bar", ...props }),
  };
});
// eslint-disable-next-line import/first
import KycDrivingLicenceScreen from "../driving-licence";

let renderer: any;
const render = (dl: any) => {
  mockDl = dl;
  act(() => {
    renderer = TestRenderer.create(<KycDrivingLicenceScreen />);
  });
};
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const bar = () => renderer.root.find((n: any) => n.props.testID === "bar" && typeof n.type !== "string").props;
const texts = () => renderer.root.findAllByType(Text).map((n: any) => n.props.children);
afterEach(() => {
  act(() => renderer?.unmount());
  mockGoBack.mockClear();
});

it("in its last 30 days: Check again opens the form, Back to your booking leaves", () => {
  render({ state: "approved", classes: ["LMV"], valid_until: inDays(20) });
  expect(bar()).toMatchObject({ layout: "cta-text", primary: { label: "Check again" }, secondary: { label: "Back to your booking" } });
  act(() => bar().secondary.onPress());
  expect(mockGoBack).toHaveBeenCalledTimes(1);
  act(() => bar().primary.onPress());
  expect(mockGoBack).toHaveBeenCalledTimes(1);
  expect(texts()).toContain("Driving licence number");
});

it("before that: one button, which leaves", () => {
  render({ state: "approved", classes: ["LMV"], valid_until: inDays(300) });
  expect(bar()).toMatchObject({ layout: "full-cta", primary: { label: "Back to your booking" } });
  expect(bar().secondary).toBeUndefined();
  act(() => bar().primary.onPress());
  expect(mockGoBack).toHaveBeenCalledTimes(1);
});

it("a re-check refused while the old one counts: Try again opens the form", () => {
  render({ state: "rejected", classes: ["LMV"], valid_until: inDays(20) });
  expect(bar()).toMatchObject({ layout: "full-cta", primary: { label: "Try again" } });
  act(() => bar().primary.onPress());
  expect(mockGoBack).not.toHaveBeenCalled();
  expect(texts()).toContain("Driving licence number");
});
