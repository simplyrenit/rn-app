import { Button, SubpageHeader, Text } from "@/components/core";
import { NonScrollableContainer } from "@/components/core/non-scrollable-container";
import { SCREEN_GUTTER, density } from "@/lib/design-tokens";
import { useTheme } from "@/lib/theme";
import { useTypedNavigation } from "@/lib/types";
import React from "react";
import { Linking, ScrollView, View } from "react-native";
import { ChevronRightIcon } from "react-native-heroicons/mini";
import {
  EnvelopeOpenIcon,
  PencilIcon,
  PhoneIcon,
} from "react-native-heroicons/outline";

// Contact Us 2097:31631: each block is padded 32 top and bottom and 24 at the sides with 16 between its heading and its
// kit Secondary button (52), and a hairline closes each one. The heading's icon sits 8 from its 16/24 Bold title.
const BLOCK_PAD_V = 32;
const BLOCK_GAP = 16;
const HEADING_GAP = 8;
const GLYPH = 24;

/** A block: an icon and heading, then one full-width outline button. */
function ContactBlock({
  icon,
  heading,
  label,
  onPress,
  accessibilityHint,
}: {
  icon: React.ReactNode;
  heading: string;
  label: string;
  onPress: () => void;
  accessibilityHint: string;
}) {
  const { color } = useTheme();

  return (
    <View
      style={{
        paddingVertical: BLOCK_PAD_V,
        paddingHorizontal: SCREEN_GUTTER,
        gap: BLOCK_GAP,
        borderBottomWidth: 1,
        borderBottomColor: color.line,
      }}
    >
      <View
        style={{ flexDirection: "row", alignItems: "center", gap: HEADING_GAP }}
      >
        {icon}
        <Text
          accessibilityRole="header"
          fontSize="text-md"
          fontWeight="font-bold"
        >
          {heading}
        </Text>
      </View>
      {/* Kit Secondary with its right icon: label 14/20 SemiBold purple, 4 from a mini chevron-right 24. */}
      <Button
        variant="outline"
        accessibilityLabel={label}
        accessibilityHint={accessibilityHint}
        onPress={onPress}
      >
        <Text fontSize="text-sm" fontWeight="font-semibold" lineHeight={20} tone="brand">
          {label}
        </Text>
        <ChevronRightIcon size={GLYPH} color={color.brandText} style={{ marginLeft: 4 }} />
      </Button>
    </View>
  );
}

const ContactUsScreen: React.FC = () => {
  const { color } = useTheme();
  const router = useTypedNavigation();

  return (
    <NonScrollableContainer>
      <SubpageHeader title="Contact Us" />

      {/* The frame leaves 4pt between the header and the first block. */}
      <ScrollView
        style={{ marginTop: 4 }}
        contentContainerStyle={{ paddingBottom: density.listFooterCompact }}
      >
        <ContactBlock
          icon={<EnvelopeOpenIcon size={GLYPH} color={color.text} />}
          heading="Email us"
          label="support@simplyrenit.com"
          accessibilityHint="Opens your mail app"
          onPress={() => Linking.openURL("mailto:support@simplyrenit.com")}
        />
        <ContactBlock
          icon={<PhoneIcon size={GLYPH} color={color.text} />}
          heading="Call our customer support"
          label="+91-7297941741"
          accessibilityHint="Starts a phone call"
          onPress={() => Linking.openURL("tel:+91-7297941741")}
        />
        <ContactBlock
          icon={<PencilIcon size={GLYPH} color={color.text} />}
          heading="Leave us your feedback"
          label="Feedback & Review"
          accessibilityHint="Opens the feedback form"
          onPress={() => router.navigate("feedback")}
        />
      </ScrollView>
    </NonScrollableContainer>
  );
};

export default ContactUsScreen;
