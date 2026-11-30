import { localityFor } from "@/backend/list-flow/pickup-location";
import useAddresses from "@/backend/useAddresses";
import {
  AddressPickerSheet,
  AddressPickerSheetHandle,
} from "@/components/addresses/address-picker-sheet";
import { PickupField } from "@/components/addresses/pickup-field";
import { Notice } from "@/components/booking/parts";
import {
  BottomBar,
  FieldFrame,
  FieldLabel,
  FieldShell,
  Text,
  TextField,
  useFieldSurfaceStyle,
} from "@/components/core";
import { PickedAddress, pickupAfterPick } from "@/lib/addresses";
import { selectionFeedback } from "@/lib/haptics";
import { parseQuantity, parseWorth, MAX_QUANTITY_DIGITS, WORTH_HINT } from "@/lib/list-flow/stock";
import type { LocationValue } from "@/lib/list-flow/types";
import { createLocationRequest } from "@/lib/location-request";
import {
  MIN_TOUCH_TARGET,
  SCREEN_GUTTER,
  density,
  fontFamily,
  fontSize,
  radius,
  space,
} from "@/lib/design-tokens";
import { useTheme } from "@/lib/theme";
import { useTypedNavigation } from "@/lib/types";
import React, { useEffect, useRef, useState } from "react";
import { KeyboardTypeOptions, Pressable, TextInput, TouchableOpacity, View } from "react-native";
import { AppSwitch } from "@/components/core/switch";
import { PlanPricing } from "@/components/post/plan-pricing";
import { DraftPlan, toPlans } from "@/lib/plans";
import CountryPicker, { DARK_THEME, Flag } from "react-native-country-picker-modal";
import { Dropdown as RNEDropdown } from "react-native-element-dropdown";
import { KeyboardAwareScrollView } from "react-native-keyboard-aware-scroll-view";
import { ChevronDownIcon } from "react-native-heroicons/mini";


/** 2096:26057 description fields: 16/24 lines, 98 high for three (12 inside the 1pt edge). */
const MULTILINE = { lineHeight: 24, paddingVertical: 12 } as const;
export type ContactPerson = "Owner" | "Other";

/**
 * Everything this form collects.
 *
 * Only the edit-listing screen uses it now (the create flow is the photo-first
 * `list-flow`), and it PATCHes them; the form hands the whole set over and
 * takes no view on where it goes.
 */
export interface AboutProductValues {
  productName: string;
  brandName: string;
  modelName: string;
  /** One of the `CONDITION_OPTIONS` values: always lower case. */
  condition: string;
  productDescription: string;
  usageDescription: string;
  /** ENG-281: how it is rented and for how much, as typed. */
  plans: DraftPlan[];
  securityDeposit: string;
  /** ENG-155: units the owner has, what the item costs to replace, and the one per-product delivery exception. */
  quantity: string;
  worth: string;
  notDelivered: boolean;
  /**
   * ENG-419: the pickup, as the listing flow holds it — the public place line
   * (`locality`), the pin, and the owner-only flat and landmark. Null while the
   * listing has no pin. Only what the owner picked: the form never reads the
   * device, so opening it elsewhere cannot move the listing.
   */
  pickup: LocationValue | null;
  contactPerson: ContactPerson | null;
  otherName: string;
  otherPhoneNumber: string;
  /**
   * Dialling code chosen beside the phone number, without the "+".
   *
   * Neither screen sends this to the backend today (see the report for phase 8);
   * it is surfaced here so a caller can start to without reaching into the form.
   */
  callingCode: string;
}

interface Props {
  /** Pre-fill. Absent keys start empty, which is what the create flow wants. */
  initialValues?: Partial<AboutProductValues>;
  /**
   * What the owner still has to do here (ENG-155): a moved listing's price wants
   * confirming (saving the form does it), and one with no worth needs one.
   */
  prompts?: { confirmPrice?: boolean; needsWorth?: boolean };
  submitLabel: string;
  /**
   * First in the scrolled column, above the prompts: the edit screen's held-change notice, which 2096:25867 draws
   * inside the Body at (24, 8) rather than pinned above it.
   */
  header?: React.ReactNode;
  /**
   * May return a promise. The form awaits it and holds the button in its
   * loading state for the duration, so a caller cannot forget to say it is
   * busy — the previous `submitting` prop was passed by one of the two screens
   * and was only harmless on the other because that submit happened to be
   * synchronous.
   */
  onSubmit: (values: AboutProductValues) => void | Promise<void>;
}

const CONDITION_OPTIONS = [
  { label: "Excellent", value: "excellent" },
  { label: "Good", value: "good" },
  { label: "Fair", value: "fair" },
];


const isNonNegativeAmount = (value: string) =>
  /^\d+(\.\d{1,2})?$/.test(value) && Number(value) >= 0;

const digitsOnly = (value: string) => value.replace(/[^\d.]/g, "");

/**
 * The product form behind "Edit product details". Until ENG-10 it was shared
 * with "Tell us about your product", step 3 of the old create wizard.
 *
 * These were two 800-line copies of one screen that had drifted 439 lines
 * apart: a fix for the iOS address format, a clearing branch on the location
 * picker, a named "still needed" footer and sentence-case labels had each
 * landed on one twin only. The screens now keep their own header, submit and
 * navigation and share everything between.
 */
export function AboutProductForm({
  initialValues,
  prompts,
  submitLabel,
  header,
  onSubmit,
}: Props) {
  const navigation = useTypedNavigation();
  const { color, isDark } = useTheme();

  const [productName, setProductName] = useState(
    initialValues?.productName ?? ""
  );
  const [brandName, setBrandName] = useState(initialValues?.brandName ?? "");
  const [modelName, setModelName] = useState(initialValues?.modelName ?? "");
  const [condition, setCondition] = useState(initialValues?.condition ?? "");
  const [productDescription, setProductDescription] = useState(
    initialValues?.productDescription ?? ""
  );
  const [usageDescription, setUsageDescription] = useState(
    initialValues?.usageDescription ?? ""
  );
  const [plans, setPlans] = useState<DraftPlan[]>(
    initialValues?.plans ?? [{ unit: "day", price: "", min: 1 }]
  );
  const [securityDeposit, setSecurityDeposit] = useState(
    initialValues?.securityDeposit ?? ""
  );
  const [quantity, setQuantity] = useState(initialValues?.quantity ?? "1");
  const [worth, setWorth] = useState(initialValues?.worth ?? "");
  const [notDelivered, setNotDelivered] = useState(initialValues?.notDelivered ?? false);

  // Condition is a select, not a TextInput, so it tracks its own focus rather
  // than getting one for free from TextField. Same for the phone number, which
  // sits beside the country box.
  const [conditionFocus, setConditionFocus] = useState(false);
  const [phoneFocus, setPhoneFocus] = useState(false);

  const [contactPerson, setContactPerson] = useState<ContactPerson | null>(
    initialValues?.contactPerson ?? null
  );
  const [otherName, setOtherName] = useState(initialValues?.otherName ?? "");
  const [otherPhoneNumber, setOtherPhoneNumber] = useState(
    initialValues?.otherPhoneNumber ?? ""
  );

  const [pickup, setPickup] = useState<LocationValue | null>(initialValues?.pickup ?? null);
  const addressSheet = useRef<AddressPickerSheetHandle>(null);
  const { addresses, loading: addressesLoading } = useAddresses();
  // The listing's pickup is there from the start, and may turn out to be a
  // saved address: until the list is in, PickupField holds back the flat field
  // that a card would replace. A list that never arrives must not hide it for
  // good, so the wait ends, as on the listing flow's Review.
  const [addressWaitOver, setAddressWaitOver] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setAddressWaitOver(true), 4000);
    return () => clearTimeout(timer);
  }, []);
  const addressesSettled = !addressesLoading || addressWaitOver;

  const [submitting, setSubmitting] = useState(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const [country, setCountry] = useState<{
    cca2: any;
    callingCode: string;
  }>({ cca2: "IN", callingCode: "91" });

  const conditionSurface = useFieldSurfaceStyle({
    focused: conditionFocus,
    // This component renders the FieldFrame, so it cannot read it.
    frame: true,
  });

  // The listing flow's pickup, rule for rule (ENG-419): a saved address brings
  // its own flat and landmark, a spot on the map keeps only text the owner
  // typed for a one-off spot. The saved address itself is never written here.
  const onPickAddress = (picked: PickedAddress) => {
    setPickup((current) => pickupAfterPick(current, picked, addresses));
  };

  const openLocationPicker = () => {
    // The sheet, unless the owner is known to have nothing saved: then the map
    // opens directly, as on Review. "Still loading" is not "none".
    if (addressesLoading || addresses.length > 0) {
      addressSheet.current?.present();
      return;
    }
    navigation.navigate("LocationModal", {
      requestId: createLocationRequest(async (coords) => {
        // The picker's "skip" is not a request to forget the pickup.
        if (!coords) return;
        // Never the picker's street-level line: `location` is public.
        const locality = (await localityFor(coords.latitude, coords.longitude)) ?? "";
        if (!mounted.current) return;
        const spot = { lat: coords.latitude, long: coords.longitude, locality, addressLine1: "", addressLine2: "" };
        setPickup((current) => pickupAfterPick(current, spot, addresses));
      }),
    });
  };

  /**
   * What is still missing, named.
   *
   * There are eight required fields spread over three screens of scroll, and
   * the footer only said "Fill in every required field to continue" — so the
   * customer had to hunt for the one they had skipped. The edit twin never got
   * this and still disables its button silently.
   */
  const missingFields = [
    !productName.trim() && "a product name",
    !condition && "a condition",
    !productDescription.trim() && "a description",
    toPlans(plans) === null && "a price",
    !isNonNegativeAmount(securityDeposit) && "a security deposit",
    parseWorth(worth) === null && "what it is worth",
    parseQuantity(quantity) === null && "how many you have",
    // As at listing: a pin with no name would reach the server as an empty
    // public `location`. The flat line is the owner's to leave out.
    !pickup?.locality.trim() && "a pickup location",
    !(
      contactPerson === "Owner" ||
      (otherName.trim() && otherPhoneNumber.trim())
    ) && "a contact person",
  ].filter(Boolean) as string[];

  const allFieldsFilled = missingFields.length === 0;

  const missingLabel =
    missingFields.length === 0
      ? ""
      : missingFields.length === 1
      ? `Still needed: ${missingFields[0]}`
      : missingFields.length <= 3
      ? `Still needed: ${missingFields.slice(0, -1).join(", ")} and ${
          missingFields[missingFields.length - 1]
        }`
      : `Still needed: ${missingFields.length} fields, starting with ${missingFields[0]}`;

  const handleSubmit = async () => {
    if (!allFieldsFilled || submitting) return;

    setSubmitting(true);

    try {
      await onSubmit({
        productName,
        brandName,
        modelName,
        condition,
        productDescription,
        usageDescription,
        plans,
        securityDeposit,
        quantity,
        worth,
        notDelivered,
        pickup,
        contactPerson,
        otherName,
        otherPhoneNumber,
        callingCode: country.callingCode,
      });
    } catch (error) {
      // The screen owns the customer-facing message. This only stops a
      // rejected submit from escaping as an unhandled promise rejection,
      // which is what would happen now that the press handler is async.
      console.error("Could not submit the product form:", error);
    } finally {
      // A successful submit navigates away on both screens, so this would
      // otherwise be a setState on an unmounted component.
      if (mounted.current) {
        setSubmitting(false);
      }
    }
  };

  // TextField and PickupField keep the old form gap under themselves; the 2.1 column (2096:26057 Body, gap 24 and
  // the contact group's 12) spaces them instead.
  const flush = { marginBottom: -density.fieldGap };

  const pickContact = (next: ContactPerson) => {
    selectionFeedback();
    setContactPerson(next);
    if (next === "Owner") {
      setOtherName("");
      setOtherPhoneNumber("");
    }
  };

  return (
    <FieldFrame>
    <KeyboardAwareScrollView
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      // The keyboard covered whichever field a customer tapped, and the
      // primary CTA below it, on the two longest forms in the app — a
      // plain ScrollView does not scroll a focused input into view for you.
      // The pinned strip and bar sit over the bottom of the scroll, so a focused field clears them too. The phone
      // input is shorter than its 48 box, so its box needs the larger gap (Android emulator, 2026-11-29).
      enableOnAndroid
      extraScrollHeight={space.lg + BAR_STRIP + STILL_NEEDED_STRIP}
      contentContainerStyle={{
        // 2096:26057 Body: 8 / 24 / 32, a column 24 apart. The bar below owns the bottom inset.
        paddingHorizontal: SCREEN_GUTTER,
        paddingTop: 8,
        paddingBottom: 32,
        gap: 24,
      }}
    >
      {header}

      {prompts?.confirmPrice || prompts?.needsWorth ? (
        <View accessibilityLiveRegion="polite">
          {/* The kit warning Notice with the lead-ins as Bold runs (the 2096:25867 PNG; the JSON does not carry the runs). */}
          <Notice tone="warning">
            {prompts?.confirmPrice ? (
              <>
                <Text fontSize="text-sm" fontWeight="font-bold" tone="body">
                  Confirm your prices.
                </Text>
                {" Check each is what a renter pays, then update the product."}
              </>
            ) : null}
            {prompts?.confirmPrice && prompts?.needsWorth ? "\n" : null}
            {prompts?.needsWorth ? (
              <>
                <Text fontSize="text-sm" fontWeight="font-bold" tone="body">
                  Worth is missing.
                </Text>
                {" Add what it would cost to replace. It is needed to publish."}
              </>
            ) : null}
          </Notice>
        </View>
      ) : null}

      <View style={flush}>
        <TextField
          label="Product name"
          accessibilityLabel="Product name, required"
          hint="Short and recognisable — “MacBook Air”, not a spec sheet"
          placeholder="e.g. MacBook Air"
          value={productName}
          onChangeText={setProductName}
        />
      </View>

      <View style={flush}>
        <TextField
          label="Brand name"
          placeholder="e.g. Apple"
          value={brandName}
          onChangeText={setBrandName}
        />
      </View>

      <View style={flush}>
        <TextField
          label="Model name/number"
          placeholder="e.g. MacBook Air 2024"
          value={modelName}
          onChangeText={setModelName}
        />
      </View>

      <View>
        <FieldLabel label="Condition" />
        {/* The kit select (2096:26057 "Condition"): the field box with a mini chevron 20 at 60%. */}
        <RNEDropdown
          accessibilityLabel="Condition, required"
          onFocus={() => setConditionFocus(true)}
          onBlur={() => setConditionFocus(false)}
          style={{ ...conditionSurface, height: conditionSurface.minHeight }}
          activeColor={color.surfaceRaised}
          containerStyle={{
            marginTop: space.sm,
            backgroundColor: color.surface,
            borderRadius: radius.group,
            // The border colour was set without a width, so the list floated
            // over the canvas with no edge at all.
            borderWidth: 1,
            borderColor: color.inputLine,
            overflow: "hidden",
          }}
          itemTextStyle={{
            color: color.text,
            fontFamily: fontFamily.regular,
            fontSize: fontSize.md,
          }}
          itemContainerStyle={{
            borderBottomWidth: 1,
            borderBottomColor: color.line,
          }}
          placeholderStyle={{
            color: color.placeholder,
            fontFamily: fontFamily.regular,
            fontSize: fontSize.md,
          }}
          selectedTextStyle={{
            color: color.text,
            fontFamily: fontFamily.regular,
            fontSize: fontSize.md,
          }}
          inputSearchStyle={{
            height: MIN_TOUCH_TARGET,
            fontSize: fontSize.md,
            fontFamily: fontFamily.regular,
            borderRadius: radius.input,
            color: color.text,
          }}
          renderRightIcon={() => <ChevronDownIcon size={20} color={color.textDim} style={{ marginLeft: 8 }} />}
          data={CONDITION_OPTIONS}
          labelField="label"
          valueField="value"
          value={condition}
          onChange={(item) => setCondition(item.value)}
          renderItem={(item) => (
            <View
              style={{
                // 12 to sit under the field's own text: that inset lives in
                // `useFieldSurfaceStyle` and the space scale has no 12 step.
                paddingHorizontal: 12,
                paddingVertical: space.md,
              }}
            >
              <Text>{item.label}</Text>
            </View>
          )}
          placeholder="Select Condition"
        />
      </View>

      <View style={flush}>
        <TextField
          label="Product description"
          accessibilityLabel="Product description, required"
          hint="What it is, what’s included, anything to watch for"
          placeholder="What it is, what condition it’s in, what’s included"
          value={productDescription}
          onChangeText={setProductDescription}
          multiline
          style={MULTILINE}
        />
      </View>

      <View style={flush}>
        <TextField
          label="Usage description"
          hint="Show a renter how to use it"
          placeholder="Setup, handling, anything easy to get wrong"
          value={usageDescription}
          onChangeText={setUsageDescription}
          multiline
          style={MULTILINE}
        />
      </View>

      {/* ENG-419: the listing flow's pickup, so editing offers the saved
          addresses that listing did. The save-this-spot offer is left out
          (addressesKnown false): it saves on publish, and an edit has none;
          the sheet's "Add new address" saves one. */}
      <View style={flush}>
        <PickupField
          location={pickup}
          addresses={addresses}
          addressesKnown={false}
          addressesSettled={addressesSettled}
          saveAs={null}
          onChange={openLocationPicker}
          onChangeFlat={(text) => setPickup((current) => current && { ...current, fullAddress: text })}
          onSaveAs={() => {}}
          variant="edit"
        />
      </View>

      {/* Its own ₹ (2096:26057 "Price": the glyph as text, 8 before the figure). */}
      <PlanPricing value={plans} onChange={setPlans} showErrors variant="edit" />

      <AmountField
        label="Security deposit"
        accessibilityLabel="Security deposit, required"
        hint="Refunded when the item comes back"
        placeholder="e.g. 2500"
        prefix="₹"
        keyboardType="numeric"
        value={securityDeposit}
        onChangeText={(value) => setSecurityDeposit(digitsOnly(value))}
      />

      <AmountField
        label="Worth"
        accessibilityLabel="Worth, required"
        hint={WORTH_HINT}
        placeholder="e.g. 45000"
        prefix="₹"
        keyboardType="numeric"
        value={worth}
        onChangeText={(value) => setWorth(digitsOnly(value))}
      />

      <AmountField
        label="In stock"
        accessibilityLabel="In stock, required"
        hint="How many of this item you have to rent out"
        placeholder="1"
        keyboardType="number-pad"
        maxLength={MAX_QUANTITY_DIGITS}
        value={quantity}
        onChangeText={(value) => setQuantity(value.replace(/\D/g, ""))}
      />

      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
        }}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Text fontSize="text-md" fontWeight="font-bold">
            This product is not delivered
          </Text>
          <Text fontSize="text-xs" tone="body">
            Even if you deliver, this one is for pickup only.
          </Text>
        </View>
        <AppSwitch
          accessibilityLabel="This product is not delivered"
          value={notDelivered}
          onValueChange={setNotDelivered}
          trackColor={{ true: color.brand, false: color.inputLine }}
          thumbColor="#FFFFFF"
        />
      </View>

      <View style={{ gap: 12 }}>
        <View style={{ gap: 2 }}>
          <Text role="fieldLabel">Who should renters contact?</Text>
          <Text role="fieldHint">Who answers questions and hands the item over</Text>
        </View>

        {/* Two stacked option cards (2096:26057 "Option · Me" / "Option · Someone else"). */}
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel="Who should renters contact?, required"
          style={{ gap: 12 }}
        >
          <ContactCard
            title="Me"
            sub="Use my details"
            selected={contactPerson === "Owner"}
            onPress={() => pickContact("Owner")}
          />
          <ContactCard
            title="Someone else"
            sub="Add their details"
            selected={contactPerson === "Other"}
            onPress={() => pickContact("Other")}
          />
        </View>

        {contactPerson === "Other" ? (
          <>
            <View style={flush}>
              <TextField
                label="Name"
                accessibilityLabel="Name, required"
                placeholder="Enter name"
                value={otherName}
                onChangeText={setOtherName}
              />
            </View>

            <View>
              <FieldLabel label="Phone number" />
              <View style={{ flexDirection: "row", gap: 8 }}>
                {/* The code sits in this box (2096:26057 "Country code"). It hugs rather than taking the frame's 96:
                    the picker's Flag is a 30-wide box with a 10 margin, not the frame's emoji, and "+91" would wrap.
                    No vertical padding: the 44 target fits the 48 box, so the row stays 48 high as drawn. */}
                <FieldShell style={{ paddingVertical: 0 }}>
                  {/* The library's own filter sheet, which honours DARK_THEME.
                      The create twin replaced it with a hand-rolled TextInput
                      that carried a hardcoded black border and no placeholder
                      colour, so it was invisible in dark mode. */}
                  <CountryPicker
                    {...(isDark && { theme: DARK_THEME })}
                    withFlag
                    withCallingCode
                    withFilter
                    withCallingCodeButton
                    renderFlagButton={({ onOpen }) => (
                      <Pressable
                        onPress={onOpen}
                        accessibilityRole="button"
                        accessibilityLabel={`Change country dialling code, +${country.callingCode}`}
                        // The chevron is the affordance people aim at, so it
                        // belongs inside the target rather than beside it: it
                        // used to sit outside this Pressable as a sibling, so
                        // tapping it did nothing and the only live target was
                        // 16pt of flag, well under the 44pt floor.
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 8,
                          minHeight: MIN_TOUCH_TARGET,
                          minWidth: MIN_TOUCH_TARGET,
                        }}
                      >
                        <View style={{ flexDirection: "row", alignItems: "center" }}>
                          <Flag countryCode={country.cca2} flagSize={16} />
                          <Text fontSize="text-md" lineHeight={24}>{`+${country.callingCode}`}</Text>
                        </View>
                        <ChevronDownIcon size={16} color={color.textDim} />
                      </Pressable>
                    )}
                    countryCode={country.cca2}
                    onSelect={(selected) => {
                      setCountry({
                        cca2: selected.cca2,
                        callingCode: selected.callingCode[0],
                      });
                    }}
                  />
                </FieldShell>

                <FieldShell focused={phoneFocus} style={{ flex: 1 }}>
                  <TextInput
                    accessibilityLabel="Phone number, required"
                    maxLength={10}
                    placeholder="Enter phone number"
                    value={otherPhoneNumber}
                    keyboardType="number-pad"
                    onChangeText={setOtherPhoneNumber}
                    placeholderTextColor={color.placeholder}
                    onFocus={() => setPhoneFocus(true)}
                    onBlur={() => setPhoneFocus(false)}
                    style={{
                      flex: 1,
                      color: color.text,
                      fontFamily: fontFamily.regular,
                      fontSize: fontSize.md,
                    }}
                  />
                </FieldShell>
              </View>
            </View>
          </>
        ) : null}
      </View>
    </KeyboardAwareScrollView>

    {/* Pinned over the bar (2096:25867 "Still needed (sticky, above the CTA)"): one disabled treatment, and it
        says why it is disabled rather than leaving the customer to guess which field is missing. */}
    {!allFieldsFilled ? (
      <View
        style={{
          borderTopWidth: 1,
          borderTopColor: color.line,
          backgroundColor: color.canvas,
          paddingVertical: 6,
          paddingHorizontal: SCREEN_GUTTER,
        }}
      >
        <Text fontSize="text-sm" lineHeight={20} tone="dim" style={{ textAlign: "center" }}>
          {missingLabel}
        </Text>
      </View>
    ) : null}
    <BottomBar
      primary={{ label: submitLabel, onPress: handleSubmit, disabled: !allFieldsFilled, loading: submitting }}
      // The strip above draws the hairline; the frame's bar has none under it.
      style={!allFieldsFilled ? { borderTopWidth: 0 } : undefined}
    />
    {/* Outside the scroll view, as on Review: the sheet is a portal. */}
    <AddressPickerSheet ref={addressSheet} selected={pickup ?? undefined} onPick={onPickAddress} />
    </FieldFrame>
  );
}

/** The kit Bottom bar's strip (figma/00 2071:14467): 1 hairline + 16 + 52 + 16. */
const BAR_STRIP = 85;
/** "Still needed" over the bar: 1 hairline + 6 + 20 + 6 (2096:25867). */
const STILL_NEEDED_STRIP = 33;

/**
 * A kit Form field around a digits input: label, the box with the ₹ set against the figure, and the helper under
 * the box (2096:26057 "Security deposit" / "Worth" / "In stock"). An empty box reads "₹ e.g. 45000", all at 60%.
 */
function AmountField({
  label,
  accessibilityLabel,
  hint,
  placeholder,
  prefix,
  keyboardType,
  maxLength,
  value,
  onChangeText,
}: {
  label: string;
  accessibilityLabel: string;
  hint: string;
  placeholder: string;
  prefix?: string;
  keyboardType: KeyboardTypeOptions;
  maxLength?: number;
  value: string;
  onChangeText: (value: string) => void;
}) {
  const { color } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View>
      <FieldLabel label={label} />
      {/* "₹ 5,000" and "₹ e.g. 45000": the glyph a space before the figure. */}
      <FieldShell focused={focused} style={{ gap: 4 }}>
        {prefix ? (
          <Text fontSize="text-md" lineHeight={24} tone={value ? "default" : "dim"}>
            {prefix}
          </Text>
        ) : null}
        <TextInput
          accessibilityLabel={accessibilityLabel}
          placeholder={placeholder}
          placeholderTextColor={color.placeholder}
          keyboardType={keyboardType}
          maxLength={maxLength}
          value={value}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={{
            flex: 1,
            color: color.text,
            fontFamily: fontFamily.regular,
            fontSize: fontSize.md,
          }}
        />
      </FieldShell>
      <Text role="fieldHint" style={{ marginTop: 8 }}>
        {hint}
      </Text>
    </View>
  );
}

/**
 * One contact option (2096:26057): 68 high, a 20 radio, the title over its sub-line. Built here, not in the shared
 * `SegmentedChoice`, which `kyc/details` and the listing Review still draw side by side.
 */
function ContactCard({
  title,
  sub,
  selected,
  onPress,
}: {
  title: string;
  sub: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { color } = useTheme();
  return (
    <TouchableOpacity
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected }}
      accessibilityLabel={title}
      accessibilityHint={sub}
      activeOpacity={0.8}
      onPress={onPress}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderRadius: radius.input,
        borderWidth: 1,
        borderColor: selected ? color.brand : color.line,
        backgroundColor: selected ? color.brandPanel : color.surface,
      }}
    >
      {/* Unselected: a 1.5 ring at 60%. Selected: a white disc inside a 6 brand ring. */}
      <View
        style={{
          width: 20,
          height: 20,
          borderRadius: 10,
          borderWidth: selected ? 6 : 1.5,
          borderColor: selected ? color.brand : color.textDim,
          backgroundColor: selected ? color.surface : "transparent",
        }}
      />
      <View style={{ flex: 1, gap: 2 }}>
        <Text fontSize="text-md" lineHeight={24} fontWeight="font-semibold" tone={selected ? "brand" : "default"}>
          {title}
        </Text>
        <Text role="fieldHint">{sub}</Text>
      </View>
    </TouchableOpacity>
  );
}
