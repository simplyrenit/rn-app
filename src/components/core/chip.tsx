import { density, radius } from "@/lib/design-tokens";
import { useTheme } from "@/lib/theme";
import React from "react";
import {
  AccessibilityRole,
  AccessibilityState,
  Insets,
  LayoutChangeEvent,
  TouchableOpacity,
} from "react-native";
import { Text } from "./text";

// The kit Chip (figma/00 2073:14388): Default / Selected, 40 high, r12.

export interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  /** Optional glyph before the label (gap 6). */
  leading?: React.ReactNode;
  // Optional passthroughs (ENG-427), no visual change: the results rail measures
  // its chips to scroll the chosen one into view, and the rail's radios and the
  // spec checkboxes say `checked` rather than `selected`.
  onLayout?: (event: LayoutChangeEvent) => void;
  accessibilityRole?: AccessibilityRole;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  /** Replaces the default `{ selected }`. */
  accessibilityState?: AccessibilityState;
  /** The chip is 40 high; callers pass 2 top and bottom for the 44pt target. */
  hitSlop?: Insets;
  /**
   * A fixed width (ENG-437, the TimeSheet grid 2096:30129: 79.5 at 390). The kit then centres the label and lets it
   * run over the 16 side padding ("10:30 pm" is wider than 79.5 − 32, which RN would wrap), so the padding goes.
   * Omit it and the chip hugs its label as before.
   */
  width?: number;
  /** A taller chip (07 return-window: slots 48, days 44). Omit it for the kit's 40. */
  height?: number;
  /**
   * `"start"` (07 2089:22208's slots, 165×48): with `width`, the label starts on the 16 left padding instead of being
   * centred. The kit lets "11:00 am – 12:00 pm" (135 at x17 in 165) run into the right padding, so there is none.
   */
  align?: "start";
  /**
   * A count after the label ("Ready  3", 08 2091:21515, 21610): one text run, so it is nested in the label rather
   * than a sibling (a sibling would take the chip's gap 6). Two spaces, then the count in `textDim` at the label's
   * weight in both states. The caller's `accessibilityLabel` still names the whole chip.
   */
  count?: string;
}

export function Chip({
  label,
  selected = false,
  onPress,
  leading,
  onLayout,
  accessibilityRole = "button",
  accessibilityLabel,
  accessibilityHint,
  accessibilityState,
  hitSlop,
  width,
  height,
  align,
  count,
}: ChipProps) {
  const { color } = useTheme();
  const weight = selected ? "font-semibold" : "font-medium";
  return (
    <TouchableOpacity
      onLayout={onLayout}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={accessibilityState ?? { selected }}
      hitSlop={hitSlop}
      activeOpacity={0.6}
      disabled={!onPress}
      onPress={onPress}
      style={{
        minHeight: height ?? density.chip,
        // The kit counts its 1pt inside stroke into the layout, so the label
        // sits at 17: RN's border plus 16 of padding is the same box.
        paddingHorizontal: width === undefined ? 16 : 0,
        paddingLeft: width !== undefined && align === "start" ? 16 : undefined,
        width,
        gap: 6,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: align === "start" ? "flex-start" : "center",
        borderRadius: radius.button,
        borderWidth: 1,
        borderColor: selected ? color.brand : color.line,
        backgroundColor: selected ? color.brandPanel : color.surface,
      }}
    >
      {leading}
      <Text
        fontSize="text-sm"
        fontWeight={weight}
        // A start-aligned fixed-width chip sits in a row of equals: keep the
        // label on one line so a long window cannot make one chip taller.
        numberOfLines={align === "start" ? 1 : undefined}
        adjustsFontSizeToFit={align === "start"}
        style={[align === "start" && { flexShrink: 1 }, selected && { color: color.brandText }]}
      >
        {label}
        {count === undefined ? null : (
          <>
            {"  "}
            {/* The kit Text sets its own weight, so the nested run names the label's to inherit it. */}
            <Text fontSize="text-sm" fontWeight={weight} tone="dim">
              {count}
            </Text>
          </>
        )}
      </Text>
    </TouchableOpacity>
  );
}
