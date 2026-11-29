import { Text } from "@/components/core";
import { CheckBox } from "@/components/core/checkbox";
import React from "react";
import { View } from "react-native";

interface Props {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Opens the terms. The linked words are the link. */
  onOpenTerms: () => void;
  /** The box: 22 (10's owner terms, 2094:24997) or 24 (05's rental terms, 2089:26998). */
  size?: 22 | 24;
}

/**
 * A terms tick: a box and one sentence whose last words open the terms. One row
 * for every tick in the app, so they all read and behave the same.
 */
export function TermsTick({
  checked,
  onChange,
  onOpenTerms,
  lead,
  link,
  size = 22,
  leadTone = "body",
  underline = true,
  offLine,
}: Props & {
  /** The words before the link: "I accept the ". */
  lead: string;
  /** The linked words: "owner terms". */
  link: string;
  /** 05 draws the lead black and the link without an underline; 10 draws body text and an underlined link. */
  leadTone?: "default" | "body";
  underline?: boolean;
  offLine?: React.ComponentProps<typeof CheckBox>["offLine"];
}) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      <CheckBox checked={checked} onPress={() => onChange(!checked)} accessibilityLabel={`${lead}${link}`} size={size} offLine={offLine} />
      {/* The box's 44 target ends (44 − size) / 2 past the box; the frames put the text 10 after a 22 box (2094:24997,
          x32) and 12 after a 24 box (2089:26998, x36). 14/20; the link is SemiBold, as the 2.1 frames draw it. */}
      <Text tone={leadTone} fontSize="text-sm" style={{ flex: 1, marginLeft: (size === 24 ? 12 : 10) - (44 - size) / 2 }}>
        {lead}
        <Text
          tone="brand"
          fontSize="text-sm"
          fontWeight="font-semibold"
          accessibilityRole="link"
          style={underline ? { textDecorationLine: "underline" } : undefined}
          onPress={onOpenTerms}
        >
          {link}
        </Text>
      </Text>
    </View>
  );
}

/** The owner's terms tick: at merchant sign-up and at the start of a listing. */
export function OwnerTermsTick(props: Props) {
  return <TermsTick lead="I accept the " link="owner terms" {...props} />;
}

/** The customer's tick on the price screen, before Book now (BK-03). 05's look: black lead, no underline, the 05 off edge. */
export function RentalTermsTick(props: Props) {
  return <TermsTick lead="I agree to Renit's " link="rental terms" leadTone="default" underline={false} offLine="brandPanelLine" {...props} />;
}
