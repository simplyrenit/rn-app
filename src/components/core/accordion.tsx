import { useTheme } from "@/lib/theme";
import React, { useState } from "react";
import {
  LayoutAnimation,
  Platform,
  Pressable,
  UIManager,
  View,
} from "react-native";
import { MinusIcon, PlusIcon } from "react-native-heroicons/mini";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { Text } from "./text";

interface AccordionProps {
  question: string;
  answer: string;
  /** Opens on mount (the FAQ design fixture, 2097:31549, opens the first answer). */
  initiallyOpen?: boolean;
}

// FAQ 2097:31549: the plus/minus is heroicons' mini glyph (12pt) in a 20pt box.
const GLYPH = 20;

if (
  Platform.OS === "android" &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const Accordion: React.FC<AccordionProps> = ({ question, answer, initiallyOpen = false }) => {
  const [isOpen, setIsOpen] = useState(initiallyOpen);
  const { color } = useTheme();

  // Starts at 180 when open, so an open row draws its open pose on the first frame.
  const rotation = useSharedValue(initiallyOpen ? 180 : 0);

  const toggleAccordion = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setIsOpen(!isOpen);

    rotation.value = withTiming(isOpen ? 0 : 180, {
      duration: 300,
      easing: Easing.inOut(Easing.ease),
    });
  };

  const animatedIconStyle = useAnimatedStyle(() => {
    return {
      transform: [{ rotate: `${rotation.value}deg` }],
    };
  });

  return (
    // FAQ 2097:31549 (fix pass b3-02): a flat row, no card. The hairline is the row's own bottom stroke, so an open
    // row draws it under the answer and nothing sits between question and answer.
    <View style={{ borderBottomWidth: 1, borderBottomColor: color.line }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen }}
        accessibilityLabel={question}
        // Question 15/0, gap 12: a one-line question is 51 high, 52 with the hairline.
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          paddingVertical: 15,
        }}
        onPress={toggleAccordion}
      >
        <Text fontSize="text-sm" fontWeight="font-bold" lineHeight={21} style={{ flex: 1 }}>
          {question}
        </Text>
        <Animated.View style={animatedIconStyle}>
          {isOpen ? (
            <MinusIcon size={GLYPH} color={color.textDim} />
          ) : (
            <PlusIcon size={GLYPH} color={color.textDim} />
          )}
        </Animated.View>
      </Pressable>
      {isOpen && (
        // Answer 15/0, 16/24 at 70%: larger than its question, as the frame draws it (REVIEW still open).
        <View style={{ paddingVertical: 15 }}>
          <Text fontSize="text-md" tone="body">
            {answer}
          </Text>
        </View>
      )}
    </View>
  );
};

export default Accordion;
