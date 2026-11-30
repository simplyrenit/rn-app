import { SCREEN_GUTTER } from "@/lib/design-tokens";
import { useTheme } from "@/lib/theme";
import { useKeyboardInset } from "@/lib/use-keyboard-inset";
import React from "react";
import { StyleProp, View, ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, ButtonTone, resolveButtonStyle, useButtonLabelColor } from "./button";
import { Text } from "./text";

/** One button in a kit bar or sheet footer. */
export interface BarAction {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  accessibilityLabel?: string;
  /** `false` when `onPress` gives its own haptic (Button's tap buzz is on by default). */
  haptic?: boolean;
  /**
   * The primary's 14/20 label in the default 52 box: the kit Primary at half
   * width when its label would wrap at 16/24 ("Book for the morning", 04
   * 2089:23201; "Continue with self pickup", 2089:28473).
   */
  labelSize?: "compact";
  /** The primary drawn as a kit Secondary while the body carries the main action: in a `BottomBar` the neutral one
   * (black label; 05 2172:31760, under Re-verify), in a `SheetFooter` the brand one (07 2089:29262 "Try again"). */
  variant?: "outline";
  /** `cta-text` secondary only: the link in `dangerStrong` ("Report a problem", 09 2096:26964). */
  tone?: "danger";
  /**
   * `cta-text` secondary only: while blocked (disabled or loading), the link in `brandPanelLine` (#CAC8F7, 10
   * 2094:24997 "I'll fill it in myself") instead of the kit's `textDim`.
   */
  disabledTone?: "brandPanelLine";
}

export type BottomBarLayout =
  | "summary-cta"
  | "full-cta"
  | "secondary-primary"
  | "cta-text";

export interface BottomBarProps {
  /** Which kit layout to draw. Default `full-cta`. Ignored when `children` is given. */
  layout?: BottomBarLayout;
  /** The bar's one filled button. */
  primary?: BarAction;
  /**
   * `secondary-primary`: the outline button left of the primary.
   * `cta-text`: the text link under the primary.
   */
  secondary?: BarAction;
  /** `summary-cta`: "₹600" (20 Bold). */
  value?: string;
  /** `summary-cta`: "/day" (14 at 70%). */
  unit?: string;
  /** `summary-cta`: "Deposit ₹2,000" (12 at 60%). Omit to hide the line. */
  subLine?: string;
  /**
   * `summary-cta` with no `primary`: a 14/20 body note right-aligned in the
   * primary's place ("Not taking bookings right now", 04 2089:22597).
   */
  note?: string;
  /**
   * Legacy passthrough for `booking/parts` `BottomBar`: rendered in the bar's
   * content strip in place of a layout, keeping the hairline and insets.
   */
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

// The kit's content strip (figma/00 2071:14467): 16 above and below, 24 at the
// sides, 12 between side-by-side buttons. CTA+Text (2109:30149) is a column
// with 4 below and 4 between, the link's own 44 making up the rest.
const STRIP_PAD = 16;
const ROW_GAP = 12;
const LINK_PAD = 4;
// The legacy column `booking/parts` drew (space.sm): kept for the passthrough so
// its 23 bars do not reflow.
const LEGACY_GAP = 8;
// Secondary+Primary (2071:14449): two equal halves whatever their labels, so the basis is explicit (a content basis
// let a long label take more than its half), and no side padding, as the kit's buttons in the bar have none.
const HALF = { flexGrow: 1, flexShrink: 1, flexBasis: 0, paddingHorizontal: 0 } as const;

function PrimaryButton({ action, style }: { action: BarAction; style?: StyleProp<ViewStyle> }) {
  return (
    <Button
      variant={action.variant}
      tone={action.variant ? "neutral" : undefined}
      onPress={action.onPress}
      disabled={action.disabled}
      loading={action.loading}
      accessibilityLabel={action.accessibilityLabel ?? (action.variant ? action.label : undefined)}
      haptic={action.haptic}
      size={action.labelSize === "compact" ? "compact" : undefined}
      // The kit's bar buttons have no side padding: the label is centred in the full box (07 2171:30925's 325pt "Ask the
      // shop for 2:00 – 3:00 pm Sun 8 Nov" at x8.5 in 342; 09 2171:31305; 2089:23201's 142pt "Book for the morning" at
      // x11 in a 164), so a long label stays on one line. The Button's own 20 is the hugging kit Action's (2074:14392).
      // `compact` is a 44 box; the kit keeps the bar's 52.
      style={[{ paddingHorizontal: 0 }, action.labelSize === "compact" && { minHeight: 52 }, style]}
    >
      {action.variant ? <OutlineLabel label={action.label} tone="neutral" /> : action.label}
    </Button>
  );
}

/**
 * The outlined bar primary keeps the Primary's 16/24 SemiBold label (2172:31760; 07 2089:29262 "Try again"; 33745
 * "Go back"), in the colour the enclosing `Button` resolved. `tone` is only the fallback outside a `Button`. The one
 * copy: `BottomBar`, `SheetFooter` and `fault-report.tsx` all import it.
 */
export function OutlineLabel({ label, tone }: { label: string; tone?: ButtonTone }) {
  const color = useButtonLabelColor("outline", tone);
  return (
    <Text fontSize="text-md" fontWeight="font-semibold" lineHeight={24} style={{ color, textAlign: "center" }}>
      {label}
    </Text>
  );
}

/** The ghost link's own label (14/21 Bold) in `brandPanelLine`: `BarAction.disabledTone` while the link is blocked. */
function PanelLineLabel({ label }: { label: string }) {
  const { color, isDark } = useTheme();
  const { label: metrics } = resolveButtonStyle({ variant: "ghost", size: "default", blocked: true }, color, isDark);
  return (
    <Text
      fontSize={metrics.fontSize}
      fontWeight={metrics.fontWeight}
      lineHeight={metrics.lineHeight}
      // `brandPanelLine` is #292929 in dark, unreadable on the black bar: the kit's blocked colour instead.
      style={{ color: isDark ? color.textDim : color.brandPanelLine, textAlign: "center" }}
    >
      {label}
    </Text>
  );
}

/**
 * The 2.1 kit's Bottom bar: a hairline, then a 16/24-padded content strip in
 * one of four layouts, then the home-indicator inset.
 *
 * The bottom inset is carried over from `booking/parts`: with the keyboard up
 * (iOS) the bar sits on the keys, so the home-indicator inset is dropped; on
 * Android `useKeyboardInset` is always 0 and adjustResize does the lifting. The
 * kit draws the strip above the home indicator, not in it, so the strip keeps
 * its 16 and the inset is added below (the old bar used max(inset, 16)).
 */
export function BottomBar({
  layout = "full-cta",
  primary,
  secondary,
  value,
  unit,
  subLine,
  note,
  children,
  style,
}: BottomBarProps) {
  const { color } = useTheme();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardInset();
  // CTA+Text with no link is a Full CTA: its 4pt bottom only works with the
  // link's own 44 above it.
  const isLinkLayout = children === undefined && layout === "cta-text" && secondary !== undefined;

  const content = (() => {
    if (children !== undefined) return children;
    switch (layout) {
      case "summary-cta":
        return (
          <>
            <View style={{ gap: 2 }}>
              <View style={{ flexDirection: "row", alignItems: "baseline", gap: 4 }}>
                <Text fontSize="text-lg" fontWeight="font-bold" lineHeight={28}>
                  {value}
                </Text>
                {unit ? (
                  <Text fontSize="text-sm" lineHeight={20} tone="body">
                    {unit}
                  </Text>
                ) : null}
              </View>
              {subLine ? (
                <Text fontSize="text-xs" lineHeight={16} tone="dim">
                  {subLine}
                </Text>
              ) : null}
            </View>
            {primary ? (
              <PrimaryButton action={primary} style={{ flex: 1 }} />
            ) : note ? (
              // 2089:22597 sets it 31 from the strip's top (2 below centre), not centred on the summary.
              <Text fontSize="text-sm" lineHeight={20} tone="dim" style={{ flex: 1, textAlign: "right", marginTop: 4 }}>
                {note}
              </Text>
            ) : null}
          </>
        );
      case "secondary-primary":
        return (
          <>
            {secondary ? (
              <Button
                variant="outline"
                onPress={secondary.onPress}
                disabled={secondary.disabled}
                loading={secondary.loading}
                accessibilityLabel={secondary.accessibilityLabel}
                style={HALF}
              >
                {secondary.label}
              </Button>
            ) : null}
            {primary ? <PrimaryButton action={primary} style={HALF} /> : null}
          </>
        );
      case "cta-text":
        return (
          <>
            {/* Without a link the bar is a row, where only flex fills the width. */}
            {primary ? <PrimaryButton action={primary} style={isLinkLayout ? { alignSelf: "stretch" } : { flex: 1 }} /> : null}
            {secondary ? (
              <Button
                variant="ghost"
                tone={secondary.tone}
                onPress={secondary.onPress}
                disabled={secondary.disabled}
                loading={secondary.loading}
                accessibilityLabel={secondary.accessibilityLabel ?? secondary.label}
              >
                {secondary.disabledTone && (secondary.disabled || secondary.loading) ? (
                  <PanelLineLabel label={secondary.label} />
                ) : (
                  secondary.label
                )}
              </Button>
            ) : null}
          </>
        );
      case "full-cta":
      default:
        return primary ? <PrimaryButton action={primary} style={{ flex: 1 }} /> : null;
    }
  })();

  return (
    <View
      style={[
        {
          borderTopWidth: 1,
          borderTopColor: color.line,
          backgroundColor: color.canvas,
          paddingHorizontal: SCREEN_GUTTER,
          paddingTop: STRIP_PAD,
          paddingBottom: (isLinkLayout ? LINK_PAD : STRIP_PAD) + (keyboard ? 0 : insets.bottom),
        },
        children !== undefined
          ? { gap: LEGACY_GAP }
          : isLinkLayout
          ? { alignItems: "center", gap: LINK_PAD }
          : { flexDirection: "row", alignItems: "center", gap: ROW_GAP },
        style,
      ]}
    >
      {content}
    </View>
  );
}
