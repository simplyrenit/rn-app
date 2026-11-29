import { useKycStatus } from "@/backend/kyc";
import { SectionHeader, SubpageHeader, Text } from "@/components/core";
// By path, not the barrel: the kit bar is a newer piece than the barrel mocks some tests carry.
import { BottomBar } from "@/components/core/bottom-bar";
import { CheckBox } from "@/components/core/checkbox";
import { NonScrollableContainer } from "@/components/core/non-scrollable-container";
import { Panel } from "@/components/booking/parts";
import { KycChip } from "@/components/kyc/kyc-chip";
import { SCREEN_GUTTER, MIN_TOUCH_TARGET } from "@/lib/design-tokens";
import { track } from "@/lib/events";
import { useGlobalContext } from "@/context/global-context";
import { consentSections, KYC_CONSENT_VERSION, KYC_INDIVIDUAL_CONSENT_VERSION } from "@/lib/kyc-consent";
import { useTheme } from "@/lib/theme";
import { RouteProps, useTypedNavigation } from "@/lib/types";
import { StackActions, useRoute } from "@react-navigation/native";
import React, { useEffect, useRef, useState } from "react";
import { ScrollView, TouchableOpacity, View } from "react-native";
import {
  BuildingOffice2Icon,
  ChevronRightIcon,
  DevicePhoneMobileIcon,
  IdentificationIcon,
} from "react-native-heroicons/outline";

// figma/05 2089:30670: the hero is the 56 KycChip on its tint with a 30 outline shield ("Shield (tint, was filled)").
const HERO = 56;
const HERO_ICON = 30;
const CONSENT_LABEL =
  "I've read this and agree to Renit and Cashfree Payments India Private Limited using my details to verify my business.";

const NEEDS = [
  { Icon: IdentificationIcon, text: "Your PAN" },
  { Icon: BuildingOffice2Icon, text: "Your GSTIN, if your business is registered for GST" },
  { Icon: DevicePhoneMobileIcon, text: "Your Aadhaar linked to DigiLocker. You'll confirm with an OTP." },
];
const STEPS = ["Enter your details", "Confirm with DigiLocker", "Our team reviews. We'll notify you."];

// A person's ID check (ENG-351): their own PAN and Aadhaar, nothing about a business.
const PERSON = {
  header: "Check your ID",
  title: "Check your ID",
  // ENG-446: a check lasts KYC_VALID_MONTHS (12); `valid_months` from the status words it when known.
  body: (months: number) =>
    `Renit checks your ID before you book. A check stays valid for ${months} months.`,
  needs: [
    { Icon: IdentificationIcon, text: "Your own PAN" },
    { Icon: DevicePhoneMobileIcon, text: "Your Aadhaar linked to DigiLocker. You'll confirm with an OTP." },
  ],
  optional: "It takes a few minutes, and you only do it once a year.",
  consent:
    "I've read this and agree to Renit and Cashfree Payments India Private Limited using my details to check my ID.",
};
const BUSINESS = {
  header: "Verify your business",
  title: "Get a Verified business badge",
  body: (months: number) =>
    `Renters see the badge on your profile and your listings, and can filter search to verified businesses. It stays valid for ${months} months.`,
  needs: NEEDS,
  optional: "Verification is optional. You can keep listing without it. It will be needed for payouts when they launch.",
  consent: CONSENT_LABEL,
};

/**
 * What verification is, what happens to the person's data, and an informed yes before any
 * identity field is shown. A business account gets the business check; anyone else the ID check
 * (ENG-351), as rn-api decides it. Nothing is sent from this screen: the consent version goes with the
 * start request, and the box starts unticked every time the screen opens.
 */
export default function KycIntroScreen() {
  const navigation = useTypedNavigation();
  const route = useRoute<RouteProps<"KycIntro">>();
  // Dev only (ENG-430, the ENG-428 route-param seed): a design fixture's scroll offset, for the crops of the full
  // scroll (2089:30670). Release builds constant-fold `__DEV__`, so the seed is never read there.
  const design = __DEV__ ? (route.params as { design?: { scrollY?: number } } | undefined)?.design : undefined;
  const scrollRef = useRef<ScrollView>(null);
  const { color } = useTheme();
  const [agreed, setAgreed] = useState(false);
  const source = route.params?.source ?? "profile";
  const supersede = route.params?.supersede;
  const { userDetails } = useGlobalContext();
  const person = userDetails?.account_type !== "merchant";
  const words = person ? PERSON : BUSINESS;
  const months = useKycStatus().data?.valid_months ?? 12;
  const version = person ? KYC_INDIVIDUAL_CONSENT_VERSION : KYC_CONSENT_VERSION;

  useEffect(() => {
    track("kyc_intro_viewed", { source });
    // Once per mount, whatever the params do later.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const next = () => {
    track("kyc_consent_accepted", { version });
    const stacked = source === "booking" || source === "listing";
    const params = { ...(supersede ? { supersede: true as const } : {}), ...(stacked ? { source } : {}) };
    // From a price screen or a listing, pushed: `navigate` would jump back to an older form under it and drop that screen.
    if (stacked) navigation.dispatch(StackActions.push("KycDetails", params));
    else navigation.navigate("KycDetails", params);
  };

  const seedScroll = design?.scrollY
    ? () => requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: design.scrollY, animated: false }))
    : undefined;

  return (
    <NonScrollableContainer>
      <SubpageHeader title={words.header} />
      <ScrollView
        ref={scrollRef}
        // Dev seed, on the next frame and again on layout: the bar below mounts after the first layout, and an offset
        // clamped to the taller first view would stay (iOS stopped 47 short).
        onContentSizeChange={seedScroll}
        onLayout={seedScroll}
        contentContainerStyle={{ paddingHorizontal: SCREEN_GUTTER, paddingTop: 16, paddingBottom: 24, gap: 24 }}
      >
        <View style={{ gap: 12 }}>
          <KycChip icon="shield" tone="brand" size={HERO} iconSize={HERO_ICON} />
          <Text role="screenTitle" accessibilityRole="header">
            {words.title}
          </Text>
          <Text tone="body" fontSize="text-sm">
            {words.body(months)}
          </Text>
        </View>

        <View style={{ paddingTop: 8, gap: 12 }}>
          <SectionHeader title="What you'll need" gutter={false} flush />
          {words.needs.map(({ Icon, text }) => (
            <View key={text} style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
              <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <Icon size={22} color={color.brandText} />
              </View>
              <Text tone="body" fontSize="text-sm" style={{ flex: 1 }}>
                {text}
              </Text>
            </View>
          ))}
        </View>

        <View style={{ paddingTop: 8, gap: 8 }}>
          <SectionHeader title="How it works" gutter={false} flush />
          {STEPS.map((step, index) => (
            <Text key={step} tone="body" fontSize="text-sm">
              {index + 1}. {step}
            </Text>
          ))}
        </View>

        <Text tone="dim" fontSize="text-sm">
          {words.optional}
        </Text>

        <Panel style={{ padding: 16, gap: 12 }}>
          <Text fontWeight="font-semibold" fontSize="text-md" lineHeight={24} accessibilityRole="header">
            How we use your information
          </Text>
          {consentSections(version).map((section) => (
            <View key={section.heading} style={{ gap: 2 }}>
              <Text fontWeight="font-semibold" fontSize="text-sm">
                {section.heading}
              </Text>
              <Text tone="body" fontSize="text-sm">
                {section.body}
              </Text>
            </View>
          ))}
          <TouchableOpacity
            accessibilityRole="link"
            onPress={() => navigation.navigate("Privacy")}
            style={{ minHeight: MIN_TOUCH_TARGET, flexDirection: "row", alignItems: "center", gap: 4 }}
          >
            <Text tone="brand" fontWeight="font-semibold" fontSize="text-sm" style={{ flex: 1 }}>
              Read our Privacy Policy
            </Text>
            <ChevronRightIcon size={18} color={color.brandText} />
          </TouchableOpacity>
          <Text tone="dim" fontSize="text-xs">
            Version {version}
          </Text>
        </Panel>

        {/* 2089:30670 "Consent tick": a 24 box, the sentence 12 right of it (x36, w306), both at the row's top. The kit
            CheckBox's 44 target centres the box 10 down and ends 10 past it: the row starts 10 higher, the sentence
            10 lower, and 2 after the target. */}
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 2, marginTop: -10 }}>
          <CheckBox
            size={24}
            offLine="brandPanelLine"
            checked={agreed}
            onPress={() => setAgreed((value) => !value)}
            accessibilityLabel={words.consent}
          />
          {/* The box carries the label for screen readers; this is the same sentence for the eye. */}
          <Text
            tone="body"
            fontSize="text-sm"
            style={{ flex: 1, paddingTop: 10 }}
            accessibilityElementsHidden
            importantForAccessibility="no"
            onPress={() => setAgreed((value) => !value)}
          >
            {words.consent}
          </Text>
        </View>
      </ScrollView>

      <BottomBar primary={{ label: "Continue", onPress: next, disabled: !agreed }} />
    </NonScrollableContainer>
  );
}
