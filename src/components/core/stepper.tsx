import { MIN_TOUCH_TARGET, radius } from "@/lib/design-tokens";
import { useTheme } from "@/lib/theme";
import React from "react";
import { TouchableOpacity } from "react-native";

/** Round minus/plus of a plan's minimum rental in 2.1 (2083:14692): 32 disc, brand-tint stroke, 44 touch target. */
const COMPACT = 32;
/** The default disc, 12 2097:29301 "Closer" / "Farther": 44, r22, white with the 1pt `color/border/default` edge. */
const DEFAULT = MIN_TOUCH_TARGET;

/** A round minus or plus button for a small count: the quick block's "How many", a plan's minimum rental. */
export function Stepper({
  label,
  onPress,
  disabled,
  compact,
  children,
}: {
  label: string;
  onPress: () => void;
  disabled: boolean;
  /** The 2.1 32pt disc (2083:14692). The 44pt touch target is kept with hitSlop. */
  compact?: boolean;
  children: React.ReactNode;
}) {
  const { color, isDark } = useTheme();
  const size = compact ? COMPACT : DEFAULT;
  const slop = compact ? (MIN_TOUCH_TARGET - COMPACT) / 2 : 0;
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      activeOpacity={0.7}
      onPress={onPress}
      hitSlop={slop ? { top: slop, bottom: slop, left: slop, right: slop } : undefined}
      style={{
        width: size,
        height: size,
        borderRadius: radius.full,
        borderWidth: 1,
        borderColor: compact ? color.brandPanelLine : color.line,
        // Dark only: the default disc's surface grey read as a filled disc on the black canvas, so it goes clear (no
        // dark frames exist: a judgement, not a measure). Light and the compact disc are unchanged.
        backgroundColor: isDark && !compact ? "transparent" : color.surface,
        alignItems: "center",
        justifyContent: "center",
        opacity: disabled ? 0.4 : 1,
      }}
    >
      {children}
    </TouchableOpacity>
  );
}
