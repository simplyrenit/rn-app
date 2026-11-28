import { Button, SubpageHeader, Text } from "@/components/core";
import { NonScrollableContainer } from "@/components/core/non-scrollable-container";
import { SCREEN_GUTTER } from "@/lib/design-tokens";
import { useTheme } from "@/lib/theme";
import { useTypedNavigation } from "@/lib/types";
import React from "react";
import { ScrollView, View } from "react-native";
import { ChevronRightIcon } from "react-native-heroicons/mini";
import { QuestionMarkCircleIcon } from "react-native-heroicons/outline";

// Who we are 2097:31688: the body is padded 28/24/24 with 48 between the blocks; the copy is 16/24 at 70%, and the
// FAQs block has 16 between its heading and its kit Secondary button (52).
const SECTION_GAP = 48;
const TOP_INSET = 28;
const BOTTOM_PAD = 24;
const BLOCK_GAP = 16;
const HEADING_GAP = 8;
const GLYPH = 24;

const WhoWeAreScreen: React.FC = () => {
  const { color } = useTheme();
  const router = useTypedNavigation();

  return (
    <NonScrollableContainer>
      <SubpageHeader title="Who we are" />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: SCREEN_GUTTER,
          paddingTop: TOP_INSET,
          gap: SECTION_GAP,
          paddingBottom: BOTTOM_PAD,
        }}
      >
        <View style={{ gap: HEADING_GAP }}>
          <Text accessibilityRole="header" fontSize="text-md" fontWeight="font-bold">
            What is Renit?
          </Text>
          <Text fontSize="text-md" style={{ color: color.textBody }}>
            Renit is a community that enables everyone to get access to anything by
            providing everyone with the most seamless rental marketplace. A place
            where anyone can ‘rent out’ their belongings to others or ‘rent in’
            anything they need. What really drives us at Renit is our simple yet
            profound vision to enable everyone around the world to access anything;
            fostering a world of shared abundance.
          </Text>
        </View>

        <View style={{ gap: BLOCK_GAP }}>
          <View
            style={{ flexDirection: "row", alignItems: "center", gap: HEADING_GAP }}
          >
            <QuestionMarkCircleIcon size={GLYPH} color={color.text} />
            <Text
              accessibilityRole="header"
              fontSize="text-md"
              fontWeight="font-bold"
            >
              FAQs
            </Text>
          </View>
          {/* Kit Secondary with its right icon: label 14/20 SemiBold purple, 4 from a mini chevron-right 24. */}
          <Button
            variant="outline"
            accessibilityLabel="Check all FAQs"
            onPress={() => router.navigate("faq")}
          >
            <Text fontSize="text-sm" fontWeight="font-semibold" lineHeight={20} tone="brand">
              Check all FAQs
            </Text>
            <ChevronRightIcon size={GLYPH} color={color.brandText} style={{ marginLeft: 4 }} />
          </Button>
        </View>
      </ScrollView>
    </NonScrollableContainer>
  );
};

export default WhoWeAreScreen;
