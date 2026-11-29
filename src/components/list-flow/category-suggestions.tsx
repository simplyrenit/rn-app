import { Text, usePressFeedback } from "@/components/core";
import { CategoryIcon, categoryDisplayName } from "@/lib/category-icons";
import { radius, space } from "@/lib/design-tokens";
import { CategoryValue } from "@/lib/list-flow/types";
import { useTheme } from "@/lib/theme";
import React from "react";
import { TouchableOpacity, View } from "react-native";
import { ChevronRightIcon } from "react-native-heroicons/mini";
import { MagnifyingGlassIcon } from "react-native-heroicons/outline";

/** The Specs card's row: 12 / 24 / 12 inside its hairline, 16 in from the left, the chevron 12 from the edge. */
const ROW_PADDING = { paddingTop: 12, paddingBottom: 12, paddingLeft: 16, paddingRight: 12 };
const ROW_MIN = 48;

function Row({
  icon,
  title,
  subtitle,
  chevron,
  last,
  onPress,
  accessibilityLabel,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  chevron?: boolean;
  last: boolean;
  onPress: () => void;
  accessibilityLabel: string;
}) {
  const { color } = useTheme();
  const feedback = usePressFeedback();
  return (
    <TouchableOpacity
      activeOpacity={1}
      onPress={onPress}
      onPressIn={feedback.onPressIn}
      onPressOut={feedback.onPressOut}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={[
        {
          ...ROW_PADDING,
          minHeight: ROW_MIN,
          flexDirection: "row",
          alignItems: "center",
          gap: space.sm,
          borderBottomWidth: last ? 0 : 1,
          borderBottomColor: color.line,
        },
        feedback.pressStyle,
      ]}
    >
      {icon}
      <View style={{ flex: 1 }}>
        <Text fontSize="text-md" lineHeight={24} tone={subtitle ? "default" : "dim"} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text fontSize="text-sm" lineHeight={20} tone="body" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {chevron ? <ChevronRightIcon size={20} color={color.textDim} /> : null}
    </TouchableOpacity>
  );
}

/**
 * ENG-468: the Category field while the model was unsure. Its top guesses
 * (at most 3, each a real sub-category) as one-tap rows, each naming its
 * parent so look-alike titles ("Other", "Handicrafts") can be told apart, and
 * "Something else" for the full sheet. A pick turns it back into the field.
 */
export function CategorySuggestions({
  suggestions,
  onPick,
  onBrowse,
}: {
  suggestions: CategoryValue[];
  onPick: (value: CategoryValue) => void;
  onBrowse: () => void;
}) {
  const { color } = useTheme();
  return (
    <View
      style={{
        borderRadius: radius.button,
        borderWidth: 1,
        borderColor: color.line,
        backgroundColor: color.surface,
        overflow: "hidden",
      }}
    >
      <Text fontSize="text-sm" lineHeight={20} tone="body" style={{ paddingHorizontal: 16, paddingTop: 12 }}>
        We're not sure. Pick one:
      </Text>
      {suggestions.map((s) => {
        const title = categoryDisplayName(s.title);
        const parent = categoryDisplayName(s.parent);
        return (
          <Row
            key={`${s.parent}|${s.title}`}
            icon={<CategoryIcon name={s.parent} size={20} color={color.text} />}
            title={title}
            subtitle={parent}
            last={false}
            onPress={() => onPick(s)}
            accessibilityLabel={`Category, ${title} · ${parent}`}
          />
        );
      })}
      <Row
        icon={<MagnifyingGlassIcon size={20} color={color.textDim} />}
        title="Something else"
        chevron
        last
        onPress={onBrowse}
        accessibilityLabel="Choose another category"
      />
    </View>
  );
}
