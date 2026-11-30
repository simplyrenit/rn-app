import {
  BottomBar,
  Button,
  SubpageHeader,
  Text,
  TextField,
  useButtonLabelColor,
  useFieldSurfaceStyle,
} from "@/components/core";
import { NonScrollableContainer } from "@/components/core/non-scrollable-container";
import { useGlobalContext } from "@/context/global-context";
import { createLocationRequest } from "@/lib/location-request";
import {
  RouteProps,
  UnavailabilityFormData,
  useTypedNavigation,
} from "@/lib/types";
import React, { useCallback, useEffect, useState } from "react";
import { TextInput, TextInputProps, TouchableOpacity, View } from "react-native";
import {
  CalendarIcon,
  PencilSquareIcon,
  MapPinIcon,
} from "react-native-heroicons/outline";
import { ChevronRightIcon as ChevronRightMini } from "react-native-heroicons/mini";
import { KeyboardAwareScrollView } from "react-native-keyboard-aware-scroll-view";
import DateRangePicker from "@/components/core/date-range-picker";
import { useRoute } from "@react-navigation/native";
import moment from "moment-timezone";
import { useProfile } from "@/backend/profile";

import { toast } from "@/lib/toast";
import { fontFamily, SCREEN_GUTTER } from "@/lib/design-tokens";
import { useTheme } from "@/lib/theme";

/**
 * Dev-only design seed (DevFixture, section 14): the initial values of the form's own state, so the Submit it
 * enables is really live. Never persisted. Dates are local: `range` strings are parsed by moment, and `picker`
 * opens the picker on today..today+2, built when the screen mounts so it never goes stale.
 */
type RequestFormDesign = {
  productName?: string;
  units?: string;
  range?: { start: string; end: string };
  picker?: boolean;
  location?: { name: string; lat: number; lng: number };
  address?: string;
  contact?: string;
};

interface UnavailabilityProps {}

const UnavailabilityFormInputs: React.FC<UnavailabilityProps> = () => {
  const route = useRoute<RouteProps<"UnavailabilityFormInputs">>();
  const { category, subcategory } = route.params;
  const design = __DEV__ ? (route.params as { design?: RequestFormDesign } | undefined)?.design : undefined;
  const [range, setRange] = useState(() => {
    if (design?.picker) {
      // The picker's own dates are UTC midnight of the tapped day (`new Date("YYYY-MM-DD")`) and it marks them
      // with toISOString, so a local-midnight seed is marked a day early east of UTC: build today's local date
      // the same way a tap would.
      const day = (offset: number) => new Date(moment().add(offset, "days").format("YYYY-MM-DD")) as Date | undefined;
      return { startDate: day(0), endDate: day(2) };
    }
    return {
      startDate: design?.range ? moment(design.range.start).toDate() : (undefined as Date | undefined),
      endDate: design?.range ? moment(design.range.end).toDate() : (undefined as Date | undefined),
    };
  });

  const router = useTypedNavigation();
  // The account's own email, from its profile (not from the sign-up details, which are no longer kept).
  const { userDetails } = useGlobalContext();
  const { color } = useTheme();
  const surface = useFieldSurfaceStyle();
  const [open, setOpen] = useState(design?.picker ?? false);
  const [selectedOption, setSelectedOption] = useState<string | null>(design?.contact ?? null);
  const [address, setAddress] = useState(design?.address ?? "");
  const [contactDetail, setContactDetail] = useState("");

  type Option = {
    label: string;
    value: string;
  };

  interface Coordinates {
    lat: number | undefined;
    lng: number | undefined;
  }
  const options: Option[] = [
    { label: "Phone", value: "phone" },
    { label: "Whatsapp", value: "whatsapp" },
    { label: "Email", value: "email" },
    { label: "SMS", value: "sms" },
    { label: "Other", value: "other" },
  ];

  const formatDate = (date: Date | undefined) => {
    if (!date) return "";
    const options: Intl.DateTimeFormatOptions = {
      month: "short",
      day: "numeric",
    };
    return date.toLocaleDateString("en-US", options);
  };
  const { submitUnavailabilityForm, loading } = useProfile();

  const [formData, setFormData] = useState({
    productName: design?.productName ?? "",
    noOfUnits: design?.units ?? "",
  });
  const [selectedLocationName, setSelectedLocationName] = useState<
    string | null
  >(design?.location?.name ?? null);
  const [selectedLocation, setSelectedLocation] =
    useState<Coordinates | null>(design?.location ? { lat: design.location.lat, lng: design.location.lng } : null);

  const handleOpenBottomSheet = () => {
    router.navigate("LocationModal", {
      requestId: createLocationRequest(handleDataFromLocation),
    });
  };

  const handleDataFromLocation = useCallback(
    (
      coords: { latitude: number; longitude: number } | null,
      addressToSend: string | null
    ) => {
      if (!coords) {
        setSelectedLocation(null);
        setSelectedLocationName(null);
        return;
      }

      setSelectedLocation({ lat: coords.latitude, lng: coords.longitude });
      setSelectedLocationName(addressToSend);
    },
    []
  );

  const handleOptionChange = (selectedOption: string | null) => {
    setSelectedOption(selectedOption ?? options[0].value);
    if (selectedOption === "email" && userDetails?.email) {
      setContactDetail(userDetails.email);
    } else {
      setContactDetail("");
    }
  };

  useEffect(() => {
    handleOptionChange(selectedOption);
  }, [selectedOption, userDetails?.email ?? ""]);

  const handleNextPress = async () => {
    const unavailabilityFormData: UnavailabilityFormData = {
      category,
      subcategory,
      coordinates: {
        type: "Point",
        coordinates: [selectedLocation?.lng ?? 0, selectedLocation?.lat ?? 0],
      },
      address: address ?? "",
      what_are_you_looking_for: formData.productName,
      quantity: formData.noOfUnits,
      when_do_you_need_it: {
        start_date: moment(range.startDate)
          .tz("Asia/Kolkata")
          .format("YYYY-MM-DDTHH:mm:ssZ"),
        end_date: moment(range.endDate)
          .tz("Asia/Kolkata")
          .format("YYYY-MM-DDTHH:mm:ssZ"),
      },
      how_to_contact: {
        mode: selectedOption ?? "",
        value: contactDetail,
      },
    };

    const { status, data } = await submitUnavailabilityForm(
      unavailabilityFormData
    );

    if (status === 201) {
      router.navigate("profile");
      toast.success("Your form has been submitted");
    } else {
      toast.error("There was an error submitting your form");
    }
  };

  const submitDisabled =
    !formData.productName ||
    !formData.noOfUnits ||
    !selectedOption ||
    !range.startDate ||
    !range.endDate ||
    !address ||
    !contactDetail ||
    !selectedLocation;

  // The date and location pickers: the kit field box, padded 12 with 12 between its 24pt icons and the 16/24 text
  // (2097:32751, 33083), where a typed field pads 16.
  const pickerBox = [surface, { paddingHorizontal: 12, flexDirection: "row" as const, alignItems: "center" as const, gap: 12 }];

  return (
    <NonScrollableContainer>
      <SubpageHeader title="Request an item" />

      <KeyboardAwareScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: 20, paddingHorizontal: SCREEN_GUTTER, paddingBottom: 24, gap: 20 }}
      >
        {/* TextField keeps the kit's 18 form gap under each field; 2 more between them and -18 under the pair put
            both at the column's 20. */}
        <View style={{ gap: 2, marginBottom: -18 }}>
          <TextField
            label="What are you looking for? (Product Name)"
            placeholder="e.g. Pressure washer"
            value={formData.productName}
            onChangeText={(text) => setFormData({ ...formData, productName: text })}
            maxFontSizeMultiplier={1.4}
          />
          <TextField
            label="Quantity or Number of Units required"
            placeholder="e.g. 2"
            value={formData.noOfUnits}
            onChangeText={(text) => setFormData({ ...formData, noOfUnits: text })}
            maxFontSizeMultiplier={1.4}
          />
        </View>

        <View style={{ gap: 8 }}>
          <Label>When do you need the product?</Label>
          <TouchableOpacity onPress={() => setOpen(true)} style={pickerBox}>
            <CalendarIcon color={color.text} size={24} />
            {/* Shrinks, one line: at a large font size on a 360dp phone the dates pushed the pencil out of the box. */}
            {range.startDate && range.endDate ? (
              <Text fontSize="text-md" lineHeight={24} numberOfLines={1} style={{ flex: 1 }}>
                {formatDate(range.startDate)} - {formatDate(range.endDate)}
              </Text>
            ) : (
              <Text fontSize="text-md" lineHeight={24} tone="dim" numberOfLines={1} style={{ flex: 1 }}>
                Select Dates
              </Text>
            )}
            {range.endDate && <PencilSquareIcon color={color.text} size={24} />}
          </TouchableOpacity>
        </View>

        <View style={{ gap: 4 }}>
          <Label>Product location</Label>
          <Helper>Mention the product's location</Helper>
          <TouchableOpacity onPress={handleOpenBottomSheet} style={pickerBox}>
            <MapPinIcon color={color.text} size={24} />
            <Text
              fontSize="text-md"
              lineHeight={24}
              tone={selectedLocationName ? undefined : "dim"}
              numberOfLines={1}
              ellipsizeMode="tail"
              style={{ flex: 1 }}
            >
              {selectedLocationName || "Select a location"}
            </Text>
            {selectedLocationName && <PencilSquareIcon color={color.text} size={24} />}
          </TouchableOpacity>
        </View>

        <View style={{ gap: 4 }}>
          <Label>Product Address</Label>
          <Helper>Add complete address where the product is located</Helper>
          <BoxInput
            placeholder="Enter address..."
            value={address}
            onChangeText={setAddress}
            multiline
            style={{ height: 128, textAlignVertical: "top" }}
          />
        </View>

        <View style={{ gap: 12 }}>
          <Label>How would you like to be contacted?</Label>
          {options.map((option) => {
            const checked = selectedOption === option.value;
            return (
              <TouchableOpacity
                key={option.value}
                onPress={handleOptionChange.bind(null, option.value)}
                accessibilityRole="radio"
                accessibilityState={{ checked }}
                accessibilityLabel={option.label}
                // The row is the frame's 24 high; the slop makes it a 36pt target without moving the 12pt rhythm.
                hitSlop={{ top: 6, bottom: 6 }}
                style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
              >
                <View
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: 10,
                    borderWidth: 2,
                    borderColor: checked ? color.brand : color.textDim,
                    backgroundColor: checked ? color.brand : "transparent",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {checked && (
                    <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color.onBrand }} />
                  )}
                </View>
                <Text fontSize="text-md" lineHeight={24}>
                  {option.label}
                </Text>
              </TouchableOpacity>
            );
          })}
          <BoxInput
            placeholder="Anything else we should know?"
            value={contactDetail}
            onChangeText={setContactDetail}
          />
        </View>
      </KeyboardAwareScrollView>

      {/* Kit Bottom bar, Full CTA (2097:32751). Children mode: a BarAction has no icon, and "Submit" keeps its chevron. */}
      <BottomBar>
        <Button disabled={submitDisabled} loading={loading} onPress={handleNextPress}>
          <SubmitLabel />
        </Button>
      </BottomBar>
      {open && (
        <DateRangePicker
          // 2097:32832: the request form's card (Sun..Sat, "D MMM", footer hairline).
          variant="request"
          startDate={range.startDate}
          endDate={range.endDate}
          onConfirm={({ startDate, endDate }) => {
            setRange({ startDate, endDate });
            setOpen(false);
          }}
          onCancel={() => setOpen(false)}
        />
      )}
    </NonScrollableContainer>
  );
};

/** A picker or box field's label: SemiBold 14/21 in the frames, where a TextField's is the kit's 14/20. */
function Label({ children }: { children: string }) {
  return (
    <Text fontSize="text-sm" fontWeight="font-semibold" lineHeight={21}>
      {children}
    </Text>
  );
}

/** The helper under a label: 12/18 at 60% (the kit `fieldHint` is 12/16). */
function Helper({ children }: { children: string }) {
  return (
    <Text fontSize="text-xs" lineHeight={18} tone="dim">
      {children}
    </Text>
  );
}

/**
 * A typed field padded 12, as the frames draw the address box and the contact line (TextField pads 16). The kit
 * focus edge is 0.5 wider, and the padding gives it back so the text does not move.
 */
function BoxInput({ style, multiline, ...props }: TextInputProps) {
  const { color } = useTheme();
  const [focused, setFocused] = useState(false);
  const surface = useFieldSurfaceStyle({ focused });
  const pad = 12 - (Number(surface.borderWidth) - 1);
  return (
    <TextInput
      {...props}
      multiline={multiline}
      placeholderTextColor={color.placeholder}
      selectionColor={color.brand}
      // The app face and the core Text's 1.4 cap: bare, it typed in the system font and grew uncapped.
      maxFontSizeMultiplier={1.4}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={[
        surface,
        {
          paddingHorizontal: pad,
          paddingVertical: multiline ? pad : 0,
          color: color.text,
          fontFamily: fontFamily.regular,
          fontSize: 16,
          ...(multiline ? { lineHeight: 24 } : null),
        },
        style,
      ]}
    />
  );
}

/** "Submit" and its mini chevron, in the colour the Button resolved (white, or white on lavender when disabled). */
function SubmitLabel() {
  const labelColor = useButtonLabelColor();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      <Text fontSize="text-md" fontWeight="font-semibold" lineHeight={24} style={{ color: labelColor }}>
        Submit
      </Text>
      <ChevronRightMini size={20} color={labelColor} />
    </View>
  );
}

export default UnavailabilityFormInputs;
