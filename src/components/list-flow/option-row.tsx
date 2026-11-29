import { Text } from "@/components/core";
import { radius, space } from "@/lib/design-tokens";
import { useTheme } from "@/lib/theme";
import React from "react";
import { TouchableOpacity, View } from "react-native";
import { CheckIcon } from "react-native-heroicons/outline";

/** Option rows in the spec sheet (2096:25258): 52, the label on the gutter and a 22 control 8 after it. */
export const OPTION_HEIGHT = 52;
const INDICATOR = 22;

/**
 * The listing flow's choice row: label left, a 22pt radio (one choice) or square checkbox (several) right, a hairline
 * under every row but the last. Shared by the spec sheet (2097:31093, 2096:25258) and "What comes with it"
 * (2168:31080). `trailing` sits left of the control; neither it nor the hint changes a row that leaves them out.
 */
export function OptionRow({
  label,
  selected,
  multi,
  last,
  onPress,
  accessibilityHint,
  trailing,
}: {
  label: string;
  selected: boolean;
  multi: boolean;
  last: boolean;
  onPress: () => void;
  accessibilityHint?: string;
  trailing?: React.ReactNode;
}) {
  const { color } = useTheme();
  return (
    <TouchableOpacity
      onPress={onPress}
      accessibilityRole={multi ? "checkbox" : "radio"}
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      style={{
        minHeight: OPTION_HEIGHT,
        flexDirection: "row",
        alignItems: "center",
        gap: space.sm,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: color.line,
      }}
    >
      <Text fontSize="text-md" lineHeight={24} style={{ flex: 1 }}>
        {label}
      </Text>
      {trailing}
      {/* Drawn here rather than with the kit CheckBox: that is a touchable of its own, and inside this row it
          would announce and fire twice. The 22pt r6 box is the frame's (2097:31093). */}
      <View
        style={{
          width: INDICATOR,
          height: INDICATOR,
          borderRadius: multi ? 6 : radius.full,
          borderWidth: 1.5,
          borderColor: selected ? color.brand : color.textDim,
          backgroundColor: multi && selected ? color.brand : "transparent",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {selected ? (
          multi ? (
            // 1.5625pt at 15pt is 2.5 in the glyph's 24-unit box.
            <CheckIcon size={15} color={color.onBrand} strokeWidth={2.5} />
          ) : (
            <View style={{ width: 12, height: 12, borderRadius: radius.full, backgroundColor: color.brand }} />
          )
        ) : null}
      </View>
    </TouchableOpacity>
  );
}
