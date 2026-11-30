import { MIN_TOUCH_TARGET } from "@/lib/design-tokens";
import { tapFeedback } from "@/lib/haptics";
import { useTheme } from "@/lib/theme";
import React from "react";
import { TouchableOpacity, View } from "react-native";
import { CheckIcon } from "react-native-heroicons/solid";

interface CheckBoxProps {
  checked: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
  /** The box: 22 (10, 04, 13: 2094:24997) or 24 (05, 08, 09: 2089:26998, 30670, 34379). */
  size?: 22 | 24;
  /**
   * The unticked edge, as each frame draws it: `textDim` 1.5 (10 2094:24997, 09 2095:24071), `brandPanelLine` 1.5
   * (05 2089:30670, 34379) or `line` 2 (04/13 address default, 2089:31227, 2097:28985).
   */
  offLine?: "textDim" | "brandPanelLine" | "line";
}

/**
 * The kit checkbox (D5): an r6 box inside a 44pt target. Ticked, a `brand` fill with a white 16 check. The target is
 * pulled left by (44 − size) / 2 so the box sits on the caller's gutter; vertically it stays centred in the 44, and the
 * caller places the row. The box used to be the whole control, which put the consent checkbox 24pt under Apple's minimum.
 */
export const CheckBox: React.FC<CheckBoxProps> = ({
  checked,
  onPress,
  accessibilityLabel,
  size = 22,
  offLine = "textDim",
}) => {
  const { color, isDark } = useTheme();

  return (
    <TouchableOpacity
      onPress={() => {
        tapFeedback();
        onPress();
      }}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={accessibilityLabel ?? "Checkbox"}
      hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
      style={{
        width: MIN_TOUCH_TARGET,
        height: MIN_TOUCH_TARGET,
        alignItems: "center",
        justifyContent: "center",
        marginLeft: -(MIN_TOUCH_TARGET - size) / 2,
      }}
    >
      <View
        style={{
          width: size,
          height: size,
          borderRadius: 6,
          borderWidth: checked ? 0 : offLine === "line" ? 2 : 1.5,
          alignItems: "center",
          justifyContent: "center",
          // The `brandPanelLine` box's surface fill is light only: in dark it drew a grey square on the black canvas
          // (no dark frames exist: a judgement, not a measure).
          backgroundColor: checked
            ? color.brand
            : offLine === "brandPanelLine" && !isDark
              ? color.surface
              : "transparent",
          borderColor: color[offLine],
        }}
      >
        {checked && <CheckIcon size={16} color={color.onBrand} />}
      </View>
    </TouchableOpacity>
  );
};
