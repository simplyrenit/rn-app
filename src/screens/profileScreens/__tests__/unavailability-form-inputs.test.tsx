import { describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { TextInput, TouchableOpacity } from "react-native";
// No type package for it is installed (it comes with jest-expo); the tests only need create and act.
// @ts-ignore
import TestRenderer, { act } from "react-test-renderer";

let mockParams: any = undefined;

jest.mock("@/context/global-context", () => ({
  useGlobalContext: () => ({ userDetails: { email: "riya.sharma@gmail.com" } }),
}));
jest.mock("@/backend/profile", () => ({
  useProfile: () => ({ submitUnavailabilityForm: jest.fn(), loading: false }),
}));
jest.mock("@react-navigation/native", () => ({ useRoute: () => ({ params: mockParams }) }));
jest.mock("@/lib/types", () => ({ useTypedNavigation: () => ({ navigate: jest.fn() }) }));
jest.mock("@/lib/theme", () => ({ useTheme: () => ({ color: {} }) }));
jest.mock("@/lib/toast", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
jest.mock("@/lib/location-request", () => ({ createLocationRequest: jest.fn() }));
jest.mock("@/components/core/non-scrollable-container", () => ({ NonScrollableContainer: ({ children }: any) => children }));
jest.mock("@/components/core/date-range-picker", () => () => null);
jest.mock("react-native-keyboard-aware-scroll-view", () => {
  const { View: V } = require("react-native");
  return { KeyboardAwareScrollView: ({ children }: any) => <V>{children}</V> };
});
jest.mock("react-native-heroicons/outline", () => ({ CalendarIcon: () => null, PencilSquareIcon: () => null, MapPinIcon: () => null }));
jest.mock("react-native-heroicons/mini", () => ({ ChevronRightIcon: () => null }));
jest.mock("@/components/core", () => {
  const { Pressable: P, Text: T, TextInput: I, View: V } = require("react-native");
  return {
    Text: ({ children }: any) => <T>{children}</T>,
    SubpageHeader: ({ title }: any) => <T>{title}</T>,
    TextField: ({ label, ...props }: any) => <I accessibilityLabel={label} {...props} />,
    BottomBar: ({ children }: any) => <V>{children}</V>,
    Button: ({ children, onPress, disabled }: any) => (
      <P accessibilityRole="button" onPress={onPress} disabled={disabled}>
        {children}
      </P>
    ),
    useButtonLabelColor: () => "#FFFFFF",
    useFieldSurfaceStyle: () => ({ borderWidth: 1 }),
  };
});

// eslint-disable-next-line import/first
import UnavailabilityFormInputs from "../unavailability_form_inputs";
// eslint-disable-next-line import/first
import { Button } from "@/components/core";

const render = () => {
  let renderer: any;
  act(() => {
    renderer = TestRenderer.create(<UnavailabilityFormInputs />);
  });
  return renderer;
};
const flatten = (children: any): string =>
  Array.isArray(children) ? children.map(flatten).join("") : children == null ? "" : String(children);
const texts = (renderer: any): string[] =>
  renderer.root.findAll((n: any) => n.type === "Text").map((t: any) => flatten(t.props.children));
const inputValues = (renderer: any): string[] => renderer.root.findAllByType(TextInput).map((i: any) => i.props.value);
const submit = (renderer: any) => renderer.root.findByType(Button);
const checkedRadios = (renderer: any): string[] =>
  renderer.root
    .findAllByType(TouchableOpacity)
    .filter((t: any) => t.props.accessibilityRole === "radio" && t.props.accessibilityState?.checked)
    .map((t: any) => t.props.accessibilityLabel);

describe("request-an-item form", () => {
  it("with no seed: Submit is disabled and Phone is pre-selected by the mount effect (2097:32751)", () => {
    mockParams = { category: "Electronics & Computing", subcategory: "Projector" };
    const renderer = render();
    expect(submit(renderer).props.disabled).toBe(true);
    expect(checkedRadios(renderer)).toEqual(["Phone"]);
    expect(texts(renderer)).toEqual(expect.arrayContaining(["Select Dates", "Select a location"]));
  });

  it("with the 33083 seed: every field filled, Email prefilled from the session, Submit live", () => {
    mockParams = {
      category: "Electronics & Computing",
      subcategory: "Projector",
      design: {
        productName: "Karcher pressure washer",
        units: "1",
        range: { start: "2026-11-27", end: "2026-11-29" },
        location: { name: "Andheri West, Mumbai, Maharashtra 400053", lat: 19.1364, lng: 72.8296 },
        address: "Flat 402, Sea Breeze CHS, Lokhandwala Complex, Andheri West, Mumbai 400053",
        contact: "email",
      },
    };
    const renderer = render();
    expect(inputValues(renderer)).toEqual([
      "Karcher pressure washer",
      "1",
      "Flat 402, Sea Breeze CHS, Lokhandwala Complex, Andheri West, Mumbai 400053",
      "riya.sharma@gmail.com",
    ]);
    // Local dates: "2026-11-27" parsed by moment is the 27th wherever the device is.
    expect(texts(renderer)).toEqual(
      expect.arrayContaining(["Nov 27 - Nov 29", "Andheri West, Mumbai, Maharashtra 400053"])
    );
    expect(checkedRadios(renderer)).toEqual(["Email"]);
    expect(submit(renderer).props.disabled).toBe(false);
  });
});
