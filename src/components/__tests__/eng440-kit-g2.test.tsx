import { describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { Text as RNText, TouchableOpacity, View } from "react-native";
// @ts-ignore: no type package for it (it comes with jest-expo); the test only needs create and act.
import TestRenderer, { act } from "react-test-renderer";

// ENG-440 G2: the kit opt-ins the shop side and the settings screens draw (plan §2 K4–K8, K11–K13). Each case pins the
// frame's numbers on the real component; the parts around it are stubbed so only the prop under test is read.

jest.mock("@/lib/theme", () => {
  const { lightColors } = require("@/lib/design-tokens");
  return { useTheme: () => ({ color: lightColors, isDark: false }) };
});
jest.mock("@/lib/haptics", () => ({ tapFeedback: () => {} }));
// Named stubs, so a case can say which glyph was drawn.
function mockIcons() {
  const made: Record<string, any> = {};
  return new Proxy(
    {},
    {
      get: (_t, key: string) => {
        if (key === "__esModule") return false;
        if (!made[key]) {
          made[key] = () => null;
          made[key].displayName = key;
        }
        return made[key];
      },
    }
  );
}
jest.mock("react-native-heroicons/mini", () => mockIcons());
jest.mock("react-native-heroicons/outline", () => mockIcons());
jest.mock("react-native-heroicons/solid", () => mockIcons());
// Stubs record their props so a case can read what its component passed down.
const mockSeen: Record<string, any[]> = {};
function mockStub(name: string) {
  return (props: any) => {
    (mockSeen[name] ??= []).push(props);
    const { Text: T } = require("react-native");
    return <T>{props.label ?? props.title ?? name}</T>;
  };
}
jest.mock("@/components/core", () => {
  const { Text: T } = require("react-native");
  return {
    Text: ({ children, style }: any) => <T style={style}>{children}</T>,
    EmptyState: (props: any) => mockStub("EmptyState")(props),
    Skeleton: () => null,
    Button: (props: any) => {
      mockStub("Button")(props);
      return props.children;
    },
  };
});
jest.mock("@/components/core/bottom-bar", () => ({ BottomBar: () => null }));
jest.mock("@/components/core/status-pill", () => ({ StatusPill: () => null }));
jest.mock("@/lib/use-keyboard-inset", () => ({ useKeyboardInset: () => 0 }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("expo-image", () => ({ Image: () => null }));
jest.mock("@/backend/help", () => ({
  useHelp: () => ({ data: undefined, isError: false }),
  helpQueryKey: (n: string) => ["help", n],
  sendHelp: jest.fn(),
  fetchHelp: jest.fn(),
}));
jest.mock("react-query", () => ({ useQueryClient: () => ({ invalidateQueries: jest.fn(), setQueryData: jest.fn() }) }));
jest.mock("@/components/core/custom-bottom-sheet-modal", () => {
  const R = require("react");
  return { __esModule: true, default: R.forwardRef(() => null) };
});
jest.mock("@/components/core/sheet-header", () => ({ SheetHeader: () => null }));
jest.mock("@/components/core/sheet-footer", () => ({ SheetFooter: () => null }));
jest.mock("@/components/core/field", () => ({ useFieldSurfaceStyle: () => ({ borderWidth: 1 }) }));
jest.mock("@gorhom/bottom-sheet", () => ({ BottomSheetTextInput: () => null }));

// eslint-disable-next-line import/first
import { ListRow } from "@/components/core/list-row";
// eslint-disable-next-line import/first
import { GetHelp } from "@/components/booking/get-help";
// eslint-disable-next-line import/first
import { BookingLoadError, Notice } from "@/components/booking/parts";
// eslint-disable-next-line import/first
import { CallButton } from "@/components/handover/parts";
// eslint-disable-next-line import/first
import { Stepper } from "@/components/core/stepper";
// eslint-disable-next-line import/first
import { RingPermissionCard } from "@/components/shop/ring-permission-card";
// eslint-disable-next-line import/first
import { lightColors } from "@/lib/design-tokens";

const render = (el: React.ReactElement) => {
  let r: any;
  act(() => {
    r = TestRenderer.create(el);
  });
  return r;
};
const flat = (style: any) => Object.assign({}, ...[style].flat(Infinity).filter(Boolean));
const rowStyle = (r: any) => flat(r.root.findByType(TouchableOpacity).props.style);
const chevrons = (r: any) => r.root.findAll((n: any) => n.type?.displayName === "ChevronRightIcon");
const textColors = (r: any) => r.root.findAllByType(RNText).map((n: any) => flat(n.props.style).color);

describe("ListRow opt-ins (K4)", () => {
  it("keeps the kit 56/72 minimum and the 24 gutter by default", () => {
    const style = rowStyle(render(<ListRow label="Get help" subLabel="Desk" onPress={() => {}} />));
    expect(style).toMatchObject({ minHeight: 72, paddingHorizontal: 24 });
    expect(style.paddingVertical).toBeUndefined();
  });

  it("padded hugs the text with 12 above and below and no minimum (09 2094:23133: 70 / 110)", () => {
    const style = rowStyle(render(<ListRow label="Get help" subLabel="Desk" padded onPress={() => {}} />));
    expect(style).toMatchObject({ paddingVertical: 12, paddingHorizontal: 24 });
    expect(style.minHeight).toBeUndefined();
  });

  it("flush drops the side padding (08 2093:21769)", () => {
    expect(rowStyle(render(<ListRow label="Get help" flush onPress={() => {}} />)).paddingHorizontal).toBe(0);
  });

  it("labelTone dim draws the label at 60% even when disabled", () => {
    const r = render(<ListRow label="Kabir hasn't come?" subLabel="Later" labelTone="dim" disabled chevron />);
    expect(textColors(r)[0]).toBe(lightColors.textDim);
  });

  it("chevron defaults to !disabled, and an explicit chevron wins over disabled", () => {
    expect(chevrons(render(<ListRow label="a" onPress={() => {}} />)).length).toBeGreaterThan(0);
    expect(chevrons(render(<ListRow label="a" disabled />)).length).toBe(0);
    expect(chevrons(render(<ListRow label="a" disabled chevron />)).length).toBeGreaterThan(0);
    expect(chevrons(render(<ListRow label="a" onPress={() => {}} chevron={false} />)).length).toBe(0);
  });
});

describe("GetHelp list opt-ins (K5)", () => {
  const booking = { number: "RN-24831", can: ["get_help"] };
  const outer = (r: any) => flat(r.root.findAllByType(View)[0].props.style);

  it("full bleed by default; padded passes padded to the row", () => {
    const r = render(<GetHelp booking={booking} layout="list" padded />);
    expect(outer(r).marginHorizontal).toBe(-24);
    expect(rowStyle(r)).toMatchObject({ paddingVertical: 12, paddingHorizontal: 24 });
  });

  it("inset keeps the row in the gutter with no side padding", () => {
    const r = render(<GetHelp booking={booking} layout="list" inset />);
    expect(outer(r).marginHorizontal).toBe(0);
    expect(rowStyle(r).paddingHorizontal).toBe(0);
  });
});

describe("CallButton (K6)", () => {
  const shut = { label: "Call Rohan", note: "Calls open at 12:00 pm", number: null } as any;
  const open = { label: "Call Kabir", note: "Calls are open", number: "+910000000000" } as any;
  const last = () => mockSeen.Button[mockSeen.Button.length - 1];

  it("puts the note noteGap under the button (default 4, 09 passes 12)", () => {
    expect(flat(render(<CallButton copy={open} />).root.findAllByType(View)[0].props.style).gap).toBe(4);
    expect(flat(render(<CallButton copy={open} noteGap={12} />).root.findAllByType(View)[0].props.style).gap).toBe(12);
  });

  it("shut and not faded is the neutral Secondary (2094:23337); open or faded keeps the brand outline", () => {
    render(<CallButton copy={shut} />);
    expect(last().tone).toBe("neutral");
    render(<CallButton copy={open} />);
    expect(last().tone).toBeUndefined();
    render(<CallButton copy={shut} faded />);
    expect(last().tone).toBeUndefined();
  });
});

describe("BookingLoadError tone (K8)", () => {
  const last = () => mockSeen.EmptyState[mockSeen.EmptyState.length - 1];
  it("defaults to the danger disc; brand is the lavender one of 06 2089:33060", () => {
    render(<BookingLoadError error={new Error("x")} what="this booking" onRetry={() => {}} />);
    expect(last().variant).toBe("error");
    expect(last().icon.props.color).toBe(lightColors.danger);
    render(<BookingLoadError error={new Error("x")} what="this booking" onRetry={() => {}} tone="brand" />);
    expect(last().variant).toBe("empty");
    expect(last().icon.props.color).toBe(lightColors.brand);
  });
});

describe("Notice action (K12)", () => {
  it("draws the action after the body, as its own child of the text column (12 2097:29504)", () => {
    const r = render(
      <Notice tone="warning" title="Every area is off" action={<RNText testID="link">Turn delivery off instead</RNText>}>
        Nobody can get delivery.
      </Notice>
    );
    const body = r.root.findAllByType(RNText).find((n: any) => n.props.children === "Nobody can get delivery.");
    // Not nested in the body's Text (where it sat 4pt high): a sibling of it in the column.
    expect(body.findAllByProps({ testID: "link" })).toHaveLength(0);
    expect(r.root.findAllByProps({ testID: "link" }).length).toBeGreaterThan(0);
    const texts = r.root.findAllByType(RNText).map((n: any) => n.props.children);
    expect(texts.indexOf("Turn delivery off instead")).toBeGreaterThan(texts.indexOf("Nobody can get delivery."));
  });
});

describe("Stepper default (K11)", () => {
  it("is the 44 r22 disc of 12 2097:29301, white with the line edge; compact stays 32", () => {
    const style = (el: React.ReactElement) => flat(render(el).root.findByType(TouchableOpacity).props.style);
    expect(style(<Stepper label="Closer" onPress={() => {}} disabled={false}>-</Stepper>)).toMatchObject({
      width: 44,
      height: 44,
      borderWidth: 1,
      borderColor: lightColors.line,
      backgroundColor: lightColors.surface,
    });
    expect(style(<Stepper label="Less" onPress={() => {}} disabled={false} compact>-</Stepper>)).toMatchObject({ width: 32 });
  });
});

describe("RingPermissionCard icon (K13)", () => {
  const permission = { state: "settings", askOnce: async () => {}, ask: async () => {}, openSettings: async () => {} } as any;
  const icons = (r: any) =>
    r.root.findAll((n: any) => /Icon$/.test(n.type?.displayName ?? "")).map((n: any) => n.type.displayName);

  it("inline draws the bell by default and the warning triangle with icon=warning (12 2096:26472)", () => {
    expect(icons(render(<RingPermissionCard enabled permission={permission} layout="inline" />))).toContain("BellIcon");
    const warn = icons(render(<RingPermissionCard enabled permission={permission} layout="inline" icon="warning" />));
    expect(warn).toContain("ExclamationTriangleIcon");
    expect(warn).not.toContain("BellIcon");
  });
});
