import { describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { Pressable, Text, TouchableOpacity, View } from "react-native";
// No type package for it is installed (it comes with jest-expo); the tests only need create and act.
// @ts-ignore
import TestRenderer, { act } from "react-test-renderer";

// ENG-440 G1: the kit CheckBox sizes, SectionHeader's titleLines, the time-range strings, the YourName error seed and the
// driving licence screen (no 2.1 frame) in its kit look.

const mockReset = jest.fn();
const mockGoBack = jest.fn();
let mockParams: any;
let mockKyc: any;

jest.mock("@/lib/theme", () => {
  const { lightColors } = require("@/lib/design-tokens");
  return { useTheme: () => ({ color: lightColors, isDark: false }) };
});
jest.mock("@/lib/haptics", () => ({ tapFeedback: jest.fn(), errorFeedback: jest.fn() }));
jest.mock("@react-navigation/native", () => ({
  useRoute: () => ({ params: mockParams }),
  StackActions: { replace: jest.fn() },
}));
jest.mock("@/lib/types", () => ({
  useTypedNavigation: () => ({ navigate: jest.fn(), goBack: mockGoBack, dispatch: jest.fn(), reset: mockReset }),
}));
jest.mock("@/backend/auth", () => ({ useAuth: () => ({ signUpUser: jest.fn(), loading: false }) }));
jest.mock("@/backend/profile", () => ({ useProfile: () => ({ updateMyDetails: jest.fn(), loading: false }) }));
jest.mock("@/backend/kyc", () => ({ useKycStatus: () => ({ data: mockKyc }), useSubmitDrivingLicence: () => jest.fn() }));
jest.mock("react-query", () => ({ useQueryClient: () => ({ invalidateQueries: jest.fn() }) }));
jest.mock("@/context/global-context", () => ({ useGlobalContext: () => ({ userDetails: null }) }));
jest.mock("@/lib/return-to", () => ({ goAfterSignIn: jest.fn() }));
jest.mock("@/lib/sign-in-proof", () => ({ requestErrorFrom: jest.fn() }));
jest.mock("@/lib/toast", () => ({ toast: { info: jest.fn(), error: jest.fn() } }));
jest.mock("@/components/kyc/kyc-chip", () => {
  const { Text: T } = require("react-native");
  return { KycChip: ({ icon, tone }: any) => <T>{`chip:${icon}:${tone}`}</T> };
});
jest.mock("@/components/booking/parts", () => {
  const { Text: T } = require("react-native");
  return { Notice: ({ children }: any) => <T>{children}</T> };
});
jest.mock("@/components/core/non-scrollable-container", () => ({ NonScrollableContainer: ({ children }: any) => children }));
jest.mock("@/components/core", () => {
  const { Pressable: P, Text: T, TextInput: I, View: V } = require("react-native");
  return {
    Text: ({ children, numberOfLines }: any) => <T numberOfLines={numberOfLines}>{children}</T>,
    TextField: ({ label, ...props }: any) => <I accessibilityLabel={label} {...props} />,
    FieldError: ({ children }: any) => (children ? <T>{children}</T> : null),
    SubpageHeader: ({ title }: any) => <T>{title}</T>,
    EmptyState: ({ title }: any) => <T>{title}</T>,
    Button: ({ children, onPress }: any) => (
      <P accessibilityRole="button" onPress={onPress}>
        <T>{children}</T>
      </P>
    ),
    NonScrollableContainer: ({ children }: any) => <V>{children}</V>,
    ScrollContainer: ({ children }: any) => <V>{children}</V>,
    BottomBar: ({ primary, children }: any) =>
      primary ? (
        <P accessibilityRole="button" onPress={primary.onPress}>
          <T>{primary.label}</T>
        </P>
      ) : (
        <V>{children}</V>
      ),
  };
});

/* eslint-disable import/first */
import { CheckBox } from "@/components/core/checkbox";
import { SectionHeader } from "@/components/core/section-header";
import { windowLabel, windowTime } from "@/lib/booking";
import { hoursRows } from "@/lib/shop";
import YourName from "@/screens/auth/your-name";
import KycDrivingLicenceScreen from "@/screens/kyc/driving-licence";
/* eslint-enable import/first */

const render = (element: React.ReactElement) => {
  let tree: any;
  act(() => {
    tree = TestRenderer.create(element);
  });
  return tree;
};
const texts = (tree: any) => tree.root.findAllByType(Text).map((node: any) => [node.props.children].flat().join(""));
const flat = (style: any) => Object.assign({}, ...[style].flat(Infinity).filter(Boolean));

describe("CheckBox (D5)", () => {
  // The box: the touchable's one View narrower than its 44 target.
  const box = (tree: any) =>
    tree.root
      .findByType(TouchableOpacity)
      .findAllByType(View)
      .map((node: any) => flat(node.props.style))
      .find((style: any) => style.width && style.width < 44);
  const target = (tree: any) => flat(tree.root.findByType(TouchableOpacity).props.style);

  it("draws a 22 r6 box by default, off in a 1.5 textDim edge, on the gutter", () => {
    const { lightColors } = require("@/lib/design-tokens");
    const tree = render(<CheckBox checked={false} onPress={() => {}} />);
    expect(box(tree)).toMatchObject({ width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: lightColors.textDim });
    expect(target(tree)).toMatchObject({ width: 44, height: 44, marginLeft: -11 });
  });

  it("draws the 24 box 10 in, ticked as a brand fill with no edge", () => {
    const { lightColors } = require("@/lib/design-tokens");
    const tree = render(<CheckBox checked size={24} onPress={() => {}} />);
    expect(box(tree)).toMatchObject({ width: 24, borderWidth: 0, backgroundColor: lightColors.brand });
    expect(target(tree).marginLeft).toBe(-10);
  });

  it("draws each frame's off edge", () => {
    const { lightColors } = require("@/lib/design-tokens");
    expect(box(render(<CheckBox checked={false} size={24} offLine="brandPanelLine" onPress={() => {}} />))).toMatchObject({
      borderWidth: 1.5,
      borderColor: lightColors.brandPanelLine,
      backgroundColor: lightColors.surface,
    });
    expect(box(render(<CheckBox checked={false} offLine="line" onPress={() => {}} />))).toMatchObject({
      borderWidth: 2,
      borderColor: lightColors.line,
    });
  });
});

describe("SectionHeader titleLines", () => {
  it("cuts the title at one line by default and at titleLines when given", () => {
    expect(render(<SectionHeader title="Other dates" />).root.findByType(Text).props.numberOfLines).toBe(1);
    expect(render(<SectionHeader title="Other dates" titleLines={2} />).root.findByType(Text).props.numberOfLines).toBe(2);
  });
});

describe("time ranges (K1)", () => {
  // 10:00–11:00 and 11:00–12:00 India time on 24 Oct 2026.
  const at = (hour: number) => new Date(Date.UTC(2026, 9, 24, hour - 5, -30)).toISOString();

  it("ties each time to its am/pm and the dash to the time before it", () => {
    expect(windowTime({ start: at(10), end: at(11) })).toBe("10:00 – 11:00 am");
    expect(windowTime({ start: at(11), end: at(12) })).toBe("11:00 am – 12:00 pm");
    // The only place left to break is after the dash.
    expect(windowLabel({ start: at(11), end: at(12) }).split(" ")).toEqual(["11:00 am –", "12:00 pm"]);
  });

  it("does the same for the shop's hours", () => {
    const day = { open: "10:00", close: "20:30" };
    expect(hoursRows({ mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: day })[0].value).toBe(
      "10 am – 8:30 pm"
    );
  });
});

describe("YourName error seed (2190:32152, 32174)", () => {
  it("shows the real path's words and Start again, which does nothing in a design session", () => {
    mockParams = { design: { firstName: "Asha", lastName: "Kapoor", error: "expired" } };
    const tree = render(<YourName />);
    expect(texts(tree)).toContain("Your code has run out. Start again to get a new one.");
    const startAgain = tree.root.findAllByType(Pressable).find((node: any) => texts({ root: node }).includes("Start again"));
    act(() => startAgain.props.onPress());
    expect(mockReset).not.toHaveBeenCalled();
  });

  it("says the account exists", () => {
    mockParams = { design: { firstName: "Asha", lastName: "Kapoor", error: "exists" } };
    expect(texts(render(<YourName />))).toContain(
      "This account already exists. Sign in the way you first did, with Google or Apple."
    );
  });

  it("has no error and no Start again without the seed's error", () => {
    mockParams = { design: { firstName: "Asha", lastName: "Kapoor" } };
    expect(texts(render(<YourName />))).not.toContain("Start again");
  });
});

describe("driving licence (ENG-448, no frame)", () => {
  it("draws the form with the 24 consent box and the verify button", () => {
    mockParams = { source: "booking" };
    mockKyc = { kyc_status: "verified", driving_licence: null };
    const tree = render(<KycDrivingLicenceScreen />);
    expect(texts(tree)).toContain("Verify driving licence");
    expect(tree.root.findByType(CheckBox).props).toMatchObject({ size: 24, offLine: "brandPanelLine" });
  });

  it("shows a verified licence as the status screen does, with the action in the bar", () => {
    mockParams = { source: "booking" };
    mockKyc = {
      kyc_status: "verified",
      driving_licence: { state: "approved", classes: ["LMV"], valid_until: "2099-01-01T00:00:00Z" },
    };
    const tree = render(<KycDrivingLicenceScreen />);
    expect(texts(tree)).toEqual(expect.arrayContaining(["chip:shield-solid:brand", "Driving licence verified", "Back to your booking"]));
    const back = tree.root.findAllByType(Pressable).find((node: any) => texts({ root: node }).includes("Back to your booking"));
    act(() => back.props.onPress());
    expect(mockGoBack).toHaveBeenCalled();
  });

  it("shows a refused licence with Try again, which opens the form", () => {
    mockParams = { source: "booking" };
    mockKyc = { kyc_status: "verified", driving_licence: { state: "rejected", classes: [], valid_until: null } };
    const tree = render(<KycDrivingLicenceScreen />);
    expect(texts(tree)).toEqual(expect.arrayContaining(["chip:exclamation:warning", "We couldn't verify your driving licence"]));
    const retry = tree.root.findAllByType(Pressable).find((node: any) => texts({ root: node }).includes("Try again"));
    act(() => retry.props.onPress());
    expect(texts(tree)).toContain("Verify driving licence");
  });
});
