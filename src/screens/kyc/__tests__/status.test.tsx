import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { ActivityIndicator, Text } from "react-native";
// No type package for it is installed (it comes with jest-expo); the tests only need create and act.
// @ts-ignore
import TestRenderer, { act } from "react-test-renderer";
jest.mock("@react-native-async-storage/async-storage", () => ({ __esModule: true, default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) } }));

let mockAccountType = "merchant";
let mockParams: any = undefined;
let mockPolling = false;
let mockData: any = undefined;
let mockStack: string[] = ["MainTabs", "KycStatus"];
let mockWithdrawLoading = false;
const mockRefetch = jest.fn(async () => undefined);
let mockResolveResume: (value: unknown) => void = () => undefined;
const mockResume = jest.fn(() => new Promise((resolve) => (mockResolveResume = resolve)));
const actionRequired = {
  kyc_status: "action_required",
  case_ref: "kyc_01",
  business_verified: false,
  business_verified_at: null,
  reason_code: null,
  next_action: { type: "resume" },
  updated_at: null,
};

jest.mock("@/context/global-context", () => ({
  useGlobalContext: () => ({ userDetails: { username: "asha", account_type: mockAccountType } }),
}));
jest.mock("@/backend/kyc", () => ({
  useKycStatus: (poll: boolean) => {
    mockPolling = poll;
    return { data: mockData ?? actionRequired, error: null, isLoading: false, refetch: mockRefetch };
  },
  useResumeKyc: () => mockResume,
  useWithdrawKyc: () => ({ mutateAsync: jest.fn(), isLoading: mockWithdrawLoading }),
  useKycBadgeSync: () => undefined,
  openDigiLocker: jest.fn(async () => false),
}));
jest.mock("@react-navigation/native", () => {
  const { useEffect } = require("react");
  return {
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
    useIsFocused: () => true,
    useRoute: () => ({ params: mockParams }),
  };
});
// One object, as React Navigation gives a screen, whose setParams lands in the route.
const mockNavigation = {
  navigate: jest.fn(),
  setParams: jest.fn((next: any) => (mockParams = { ...mockParams, ...next })),
  isFocused: () => true,
  getState: () => ({ index: mockStack.length - 1, routes: mockStack.map((name) => ({ name })) }),
};
jest.mock("@/lib/types", () => ({ useTypedNavigation: () => mockNavigation }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock("@/components/core/non-scrollable-container", () => ({ NonScrollableContainer: ({ children }: any) => children }));
jest.mock("@/components/kyc/kyc-chip", () => ({ KycChip: () => null }));
// The kit bar and the booking text link as plain touchables that keep their props, so a test reads the layout, the
// primary and the links, and can press them.
jest.mock("@/components/core/bottom-bar", () => {
  const { Pressable: P, Text: T, View: V } = require("react-native");
  const action = (a: any) =>
    a ? (
      <P accessibilityRole="button" onPress={a.onPress}>
        <T>{a.label}</T>
      </P>
    ) : null;
  return {
    BottomBar: ({ children, primary, secondary }: any) => (
      <V>
        {children}
        {action(primary)}
        {action(secondary)}
      </V>
    ),
  };
});
jest.mock("@/components/booking/parts", () => {
  const { Pressable: P, Text: T } = require("react-native");
  return {
    TextButton: ({ label, onPress }: any) => (
      <P accessibilityRole="button" onPress={onPress}>
        <T>{label}</T>
      </P>
    ),
  };
});
jest.mock("@/components/core", () => {
  const { Pressable: P, Text: T, View: V } = require("react-native");
  return {
    Text: ({ children }: any) => <T>{children}</T>,
    Skeleton: () => null,
    SectionHeader: ({ title }: any) => <T>{title}</T>,
    SubpageHeader: ({ title }: any) => <T>{title}</T>,
    EmptyState: ({ title, body }: any) => (
      <V>
        <T>{title}</T>
        <T>{body}</T>
      </V>
    ),
    Button: ({ children, onPress }: any) => (
      <P accessibilityRole="button" onPress={onPress}>
        <T>{children}</T>
      </P>
    ),
  };
});
jest.mock("@/lib/events", () => ({ track: jest.fn() }));
jest.mock("@/lib/haptics", () => ({ successFeedback: jest.fn() }));
jest.mock("@/lib/toast", () => ({ toast: { info: jest.fn(), error: jest.fn(), success: jest.fn() } }));

// eslint-disable-next-line import/first
import KycStatusScreen from "../status";
// eslint-disable-next-line import/first
import { BottomBar } from "@/components/core/bottom-bar";
// eslint-disable-next-line import/first
import { TextButton } from "@/components/booking/parts";

let mounted: any[] = [];
const render = () => {
  let renderer: any;
  act(() => {
    renderer = TestRenderer.create(<KycStatusScreen />);
  });
  mounted.push(renderer);
  return renderer;
};
const texts = (renderer: any): string[] => renderer.root.findAllByType(Text).map((t: any) => String(t.props.children));

describe("the verification status screen", () => {
  // Unmounted, so a polling timer the screen started does not outlive the test.
  afterEach(() => {
    act(() => mounted.forEach((renderer) => renderer.unmount()));
    mounted = [];
  });

  beforeEach(() => {
    mockData = undefined;
    mockStack = ["MainTabs", "KycStatus"];
    mockAccountType = "merchant";
    mockRefetch.mockClear();
    mockResume.mockClear();
  });

  it("shows anyone else their ID check (ENG-351), with no business in its words", () => {
    // A customer's or an individual owner's check; a return link or a kyc_status push can open it.
    mockAccountType = "user";
    const shown = texts(render());
    expect(shown).toContain("ID check");
    expect(shown).toContain("You started your ID check but haven't finished the DigiLocker step. It takes a couple of minutes.");
    expect(shown).not.toContain("Business verification");
    expect(mockRefetch).toHaveBeenCalled();
  });

  it("leads back to the booking when it sits on the price screen, even opened by the push with no source (ENG-351)", () => {
    mockAccountType = "user";
    mockData = { ...actionRequired, kyc_status: "verified", next_action: null };
    expect(texts(render())).not.toContain("Back to your booking");
    mockStack = ["MainTabs", "ReviewAndBook", "KycStatus"];
    expect(texts(render())).toContain("Back to your booking");
  });

  it("shows a merchant their state, read again on arrival", () => {
    const shown = texts(render());
    expect(shown).toContain("Finish verifying with DigiLocker");
    expect(mockRefetch).toHaveBeenCalled();
  });

  it("back from DigiLocker, checks for 30 s with a spinner, then stops and says so", () => {
    jest.useFakeTimers();
    try {
      mockParams = { justReturned: true };
      const renderer = render();
      expect(texts(renderer)).toContain("Checking where things stand…");
      expect(renderer.root.findAllByType(ActivityIndicator)).toHaveLength(1);
      expect(mockPolling).toBe(true);

      act(() => jest.advanceTimersByTime(29_000));
      expect(texts(renderer)).toContain("Checking where things stand…");

      act(() => jest.advanceTimersByTime(1_000));
      const shown = texts(renderer);
      expect(shown).not.toContain("Checking where things stand…");
      expect(shown).toContain(
        "If you've just finished DigiLocker, it can take a minute to show up. Pull down to refresh."
      );
      expect(renderer.root.findAllByType(ActivityIndicator)).toHaveLength(0);
      expect(mockPolling).toBe(false);
    } finally {
      mockParams = undefined;
      jest.useRealTimers();
    }
  });

  it("asks for one DigiLocker session when Continue is tapped twice in one frame", async () => {
    const renderer = render();
    const button = renderer.root
      .findAll((node: any) => node.props.accessibilityRole === "button" && typeof node.props.onPress === "function")
      .find((node: any) => node.findAllByType(Text).some((t: any) => t.props.children === "Continue verification"));
    act(() => {
      button.props.onPress();
      button.props.onPress();
    });
    expect(mockResume).toHaveBeenCalledTimes(1);
    await act(async () => mockResolveResume({ ...actionRequired, next_action: { type: "wait" } }));
  });
});

// ENG-430: the bar per state, as each 05 frame draws it (REVIEW b2-07 still open), with every condition the code had.
describe("the status screen's bars (ENG-430)", () => {
  const SUPPORT = "Questions? Contact support";
  const REMOVE = "Remove my verification data";
  const dev = (global as any).__DEV__;
  afterEach(() => {
    act(() => mounted.forEach((renderer) => renderer.unmount()));
    mounted = [];
    mockParams = undefined;
    mockData = undefined;
    mockAccountType = "merchant";
    mockWithdrawLoading = false;
    (global as any).__DEV__ = dev;
  });
  const shown = (data: object, params?: object, account = "user") => {
    mockAccountType = account;
    mockData = { ...actionRequired, next_action: null, ...data };
    mockParams = params;
    return render();
  };
  const bar = (renderer: any) => renderer.root.findByType(BottomBar).props;
  const remove = (renderer: any) => renderer.root.findAllByType(TextButton).find((b: any) => b.props.label === REMOVE);

  it("pending: no primary, so a link bar carries Questions? and Remove (30955)", () => {
    const renderer = shown({ kyc_status: "pending" }, { source: "booking" });
    const props = bar(renderer);
    expect(props.primary).toBeUndefined();
    expect(props.layout).toBeUndefined();
    const links = renderer.root.findAllByType(TextButton).map((b: any) => b.props);
    expect(links.map((l: any) => l.label)).toEqual([SUPPORT, REMOVE]);
    expect(links[1]).toMatchObject({ tone: "danger", align: "center" });
    expect(texts(renderer)).toContain("What happens next");
  });

  it("verified from a booking: the CTA+Text bar goes back to the booking, Remove is a body link (31007)", () => {
    const renderer = shown({ kyc_status: "verified" }, { source: "booking" });
    const props = bar(renderer);
    expect(props.layout).toBe("cta-text");
    expect(props.primary.label).toBe("Back to your booking");
    expect(props.secondary.label).toBe(SUPPORT);
    expect(remove(renderer).props).toMatchObject({
      tone: "danger",
      align: "start",
      accessibilityHint: "Deletes the details we hold for your verification",
    });
  });

  it("rejected: the state's own button in the bar (31055)", () => {
    const renderer = shown({ kyc_status: "rejected", reason_code: "pan_name_mismatch" });
    expect(bar(renderer)).toMatchObject({ layout: "cta-text", primary: expect.objectContaining({ label: "Try again" }) });
    expect(bar(renderer).secondary.label).toBe(SUPPORT);
  });

  it("offers no Questions? link when the state's button already is Contact support", () => {
    const renderer = shown({ kyc_status: "rejected", reason_code: "duplicate_identity" });
    expect(bar(renderer).primary.label).toBe("Contact support");
    expect(bar(renderer).secondary).toBeUndefined();
    expect(texts(renderer)).not.toContain(SUPPORT);
  });

  it("offers Remove only when there is data on file, and passes its busy state", () => {
    const none = shown({ kyc_status: "none", case_ref: null, business_verified: false });
    expect(remove(none)).toBeUndefined();
    mockWithdrawLoading = true;
    const busy = shown({ kyc_status: "rejected", reason_code: "pan_invalid" });
    expect(remove(busy).props).toMatchObject({ loading: true, disabled: true });
  });

  it("a business verified from a booking has one primary; its own button moves into the body", () => {
    const renderer = shown({ kyc_status: "verified", business_verified: true }, { source: "booking" }, "merchant");
    expect(bar(renderer).primary.label).toBe("Back to your booking");
    expect(texts(renderer).filter((t) => t === "See my public profile")).toHaveLength(1);
    expect(texts(renderer).filter((t) => t === "Back to your booking")).toHaveLength(1);
  });

  it("a check expiring soon: dates, ticks, Re-verify in the body, the way back outlined (2172:31760)", () => {
    const until = new Date(Date.now() + 12 * 86_400_000 - 3_600_000).toISOString();
    const renderer = shown(
      { kyc_status: "verified", verified_at: "2025-11-09T06:30:00Z", valid_until: until, can_reverify: true },
      { source: "booking" }
    );
    expect(bar(renderer)).toMatchObject({
      layout: "cta-text",
      primary: expect.objectContaining({ label: "Back to your booking", variant: "outline" }),
    });
    const words = texts(renderer);
    expect(words).toContain("Re-verify");
    expect(words).toEqual(expect.arrayContaining(["PAN", "Aadhaar, through DigiLocker"]));
    // The mocked Text joins its parts with commas.
    expect(words.some((t) => t.split(",").join("").startsWith("Expires in 12 days."))).toBe(true);
    expect(remove(renderer).props.align).toBe("start");
  });

  it("opened by the approval push: Continue your booking from the kept booking, seeded only in dev (2186:32051)", async () => {
    const resumeTo = { item: { name: "speaker", title: "Speaker", cover_image: null, shop_name: "SkyHire" } };
    const seeded = shown({ kyc_status: "verified" }, { design: { resumeTo } });
    await act(async () => undefined);
    expect(bar(seeded).primary.label).toBe("Continue your booking");
    act(() => bar(seeded).primary.onPress());
    expect(mockNavigation.navigate).toHaveBeenCalledWith("ReviewAndBook", resumeTo);

    (global as any).__DEV__ = false;
    const release = shown({ kyc_status: "verified" }, { design: { resumeTo } });
    await act(async () => undefined);
    expect(texts(release)).not.toContain("Continue your booking");
  });

  it("verified from a listing goes back to the listing (2186:32098)", () => {
    const renderer = shown({ kyc_status: "verified" }, { source: "listing" });
    expect(bar(renderer).primary.label).toBe("Back to your listing");
    expect(bar(renderer).secondary.label).toBe(SUPPORT);
  });

  it("withdrawn: Verify again in the bar, Remove in the body while the old case is on file (2186:32141)", () => {
    const renderer = shown({ kyc_status: "none", case_ref: "kyc_01", reason_code: "duplicate_identity" });
    expect(texts(renderer)).toContain("Your KYC was withdrawn");
    expect(bar(renderer)).toMatchObject({ layout: "cta-text", primary: expect.objectContaining({ label: "Verify again" }) });
    expect(bar(renderer).secondary.label).toBe(SUPPORT);
    expect(remove(renderer).props.align).toBe("start");
  });

  it("the `still` seed draws the live line still and keeps it past 30 s; unseeded, the timeout still fires", () => {
    jest.useFakeTimers();
    try {
      const seeded = shown({ kyc_status: "pending" }, { justReturned: true, design: { still: true } });
      expect(seeded.root.findAllByType(ActivityIndicator)).toHaveLength(0);
      act(() => jest.advanceTimersByTime(31_000));
      expect(texts(seeded)).toContain("Checking where things stand…");

      const live = shown({ kyc_status: "pending" }, { justReturned: true });
      expect(live.root.findAllByType(ActivityIndicator)).toHaveLength(1);
      act(() => jest.advanceTimersByTime(31_000));
      expect(texts(live)).toContain(
        "We're still working on it. We'll notify you when it's done. You can also check here any time."
      );

      (global as any).__DEV__ = false;
      const release = shown({ kyc_status: "pending" }, { justReturned: true, design: { still: true } });
      expect(release.root.findAllByType(ActivityIndicator)).toHaveLength(1);
      act(() => jest.advanceTimersByTime(31_000));
      expect(texts(release)).not.toContain("Checking where things stand…");
    } finally {
      jest.useRealTimers();
    }
  });
});
