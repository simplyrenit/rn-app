import { openDigiLocker, useStartKyc } from "@/backend/kyc";
import { Button, EmptyState, FieldError, FieldLabel, SubpageHeader, Text, TextField } from "@/components/core";
// By path, not the barrel: the kit bar is a newer piece than the barrel mocks some tests carry.
import { BottomBar } from "@/components/core/bottom-bar";
import { Panel } from "@/components/booking/parts";
import { NonScrollableContainer } from "@/components/core/non-scrollable-container";
import { SegmentedChoice } from "@/components/core/segmented-choice";
import { useGlobalContext } from "@/context/global-context";
import { SCREEN_GUTTER, density } from "@/lib/design-tokens";
import { track } from "@/lib/events";
import { errorFeedback } from "@/lib/haptics";
import {
  GSTIN_PATTERN,
  PAN_PATTERN,
  SHOP_LICENCE_ERROR,
  SHOP_LICENCE_PATTERN,
  UDYAM_ERROR,
  UDYAM_PATTERN,
  cleanId,
  fieldErrors,
  gstinMatchesPan,
  isBusinessPan,
  kycError,
  retryLimitBody,
} from "@/lib/kyc";
import { KYC_CONSENT_VERSION, KYC_INDIVIDUAL_CONSENT_VERSION } from "@/lib/kyc-consent";
import { useTheme } from "@/lib/theme";
import { toast } from "@/lib/toast";
import { BusinessRegistrationKind, RouteProps, useTypedNavigation } from "@/lib/types";
import { CommonActions, useRoute } from "@react-navigation/native";
import React, { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { ClipboardDocumentIcon } from "react-native-heroicons/outline";

const PAN_ERROR = "Enter a valid 10-character PAN, like ABCDE1234F.";
// The ID check is a person's own (ENG-351): rn-api refuses a business PAN for it.
const OWN_PAN_ERROR = "Use your own PAN. A person's PAN has P as its 4th letter.";
const GSTIN_ERROR = "Enter a valid 15-character GSTIN, like 22ABCDE1234F1Z5.";
const ID_INPUT = {
  autoCapitalize: "characters",
  autoCorrect: false,
  autoComplete: "off",
  textContentType: "none",
  importantForAutofill: "no",
} as const;

/** The optional Udyam or shop licence number (ENG-348), per kind. */
const REGISTRATION = {
  udyam: {
    label: "Udyam registration number",
    hint: "Like UDYAM-MH-19-0001234",
    pattern: UDYAM_PATTERN,
    error: UDYAM_ERROR,
    maxLength: 19,
  },
  shop_licence: {
    label: "Shop licence number",
    hint: "As printed on your Shops & Establishments certificate",
    pattern: SHOP_LICENCE_PATTERN,
    error: SHOP_LICENCE_ERROR,
    maxLength: 40,
  },
} as const;

/** What the registration input keeps of what was typed. */
const cleanRegistration = (text: string, length: number) =>
  text.toUpperCase().replace(/[^A-Z0-9/-]/g, "").slice(0, length);

/** A state that replaces the form: nothing the merchant types here can get past it. */
type Blocked = { title: string; body?: string; support?: boolean } | null;

// figma/05 2089:30754: the form is a column 24 apart. The kit TextField keeps its own 18 below itself, which this
// cancels so the column's gap applies (as auth/about.tsx does).
const GAP = 24;
function Field(props: React.ComponentProps<typeof TextField>) {
  return (
    <View style={{ marginBottom: -density.fieldGap }}>
      <TextField {...props} />
    </View>
  );
}

/**
 * Dev only (ENG-430, the ENG-428 route-param seed): the 05 states a design fixture opens. `pan` names one of the
 * frames' two sample PANs rather than carrying one, so no PAN is ever in route params; `failure` runs the screen's own
 * failure handling on a server answer's shape, so the words and the state are the code's; `busy` is the in-flight look
 * held still (no spinner) for a screenshot. None of them sends anything.
 */
type DetailsDesign = {
  pan?: "own" | "business";
  validate?: true;
  failure?: { status: number; code: string; details?: object };
  busy?: true;
};
const DESIGN_PAN = { own: "ABCPM1234K", business: "ABCFM1234K" } as const;

/**
 * PAN, the GST question and the GSTIN, an optional Udyam or shop licence number (ENG-348), then
 * the hand-off to DigiLocker. For a person's ID check (anyone who is not a business account,
 * ENG-351) the PAN alone: their own, with no GST and no registration.
 *
 * The PAN, GSTIN and registration number live in this component's state and nowhere else: not in route params,
 * storage, the query cache, an event or a log line. They are gone when the screen unmounts.
 * The server is the authority on both; the checks here only save a round trip.
 */
export default function KycDetailsScreen() {
  const navigation = useTypedNavigation();
  const route = useRoute<RouteProps<"KycDetails">>();
  const { color } = useTheme();
  const { userDetails } = useGlobalContext();
  const start = useStartKyc();
  const supersede = route.params?.supersede === true;
  // A price screen or a listing (ENG-449) under the check: the status screen returns to it.
  const from = route.params?.source;
  const fromBooking = from !== undefined;
  const person = userDetails?.account_type !== "merchant";
  // Release builds constant-fold `__DEV__`, so the seed is never read there.
  const design = __DEV__ ? (route.params as { design?: DetailsDesign } | undefined)?.design : undefined;
  const seedPan = design?.pan ? DESIGN_PAN[design.pan] : "";

  const [pan, setPan] = useState(seedPan);
  const [gst, setGst] = useState<"yes" | "no" | null>(null);
  const [gstin, setGstin] = useState("");
  // The `validate` seed runs the check `onBlur` runs, on the seeded PAN.
  const [panError, setPanError] = useState<string | undefined>(() =>
    design?.validate && seedPan && !(PAN_PATTERN.test(seedPan) && !(person && isBusinessPan(seedPan)))
      ? PAN_PATTERN.test(seedPan)
        ? OWN_PAN_ERROR
        : PAN_ERROR
      : undefined
  );
  const [gstError, setGstError] = useState<string | undefined>();
  const [gstinError, setGstinError] = useState<string | undefined>();
  const [regOpen, setRegOpen] = useState(false);
  const [regKind, setRegKind] = useState<BusinessRegistrationKind | null>(null);
  const [regNumber, setRegNumber] = useState("");
  const [regError, setRegError] = useState<string | undefined>();
  const [banner, setBanner] = useState<string | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  // The banner sits at the end of the body (2089:30837). Server failures give no toast or haptic, so bring it into
  // view or a merchant on a long business form taps and sees nothing change.
  useEffect(() => {
    if (banner) requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
  }, [banner]);
  const [blocked, setBlocked] = useState<Blocked>(null);
  // Stays true from the request until the DigiLocker session has closed, so a second tap does nothing.
  // `busy` drives the button; the ref is the guard, because two taps in one frame both see the
  // state from before the first one.
  const [busy, setBusy] = useState(design?.busy === true);
  const inFlight = useRef(false);
  const panInput = useRef<TextInput>(null);
  const gstinInput = useRef<TextInput>(null);
  const regInput = useRef<TextInput>(null);

  const panOk = PAN_PATTERN.test(pan) && !(person && isBusinessPan(pan));
  const gstinOk = GSTIN_PATTERN.test(gstin);
  const reg = regKind ? REGISTRATION[regKind] : null;
  // Sent only when the block is open and both halves are filled; an open, empty block is skipped.
  const regFilled = !person && regOpen && reg !== null && regNumber !== "";
  const regOk = !regFilled || reg.pattern.test(regNumber);
  const ready = panOk && (person || (gst !== null && (gst === "no" || gstinOk))) && regOk;

  const closeRegistration = () => {
    setRegOpen(false);
    setRegKind(null);
    setRegNumber("");
    setRegError(undefined);
  };

  const toStatus = (justReturned = false) => {
    if (fromBooking) {
      // Back from the status screen lands on the price screen or listing it came from (ENG-351, ENG-449), never on a
      // form that held a PAN: every verification screen above it goes, the status screen takes their place.
      navigation.dispatch((state) => {
        const routes = [...state.routes];
        while (routes.length > 1 && routes[routes.length - 1].name.startsWith("Kyc")) routes.pop();
        const params = { source: from, ...(justReturned ? { justReturned: true } : {}) };
        return CommonActions.reset({
          ...state,
          routes: [...routes, { key: `KycStatus-${Date.now()}`, name: "KycStatus", params }],
          index: routes.length,
        });
      });
      return;
    }
    // Back from the status screen lands on Profile, never on a form that held a PAN.
    navigation.reset({
      index: 1,
      routes: [
        { name: "MainTabs", params: { screen: "Profile" } },
        { name: "KycStatus", params: justReturned ? { justReturned: true } : undefined },
      ],
    });
  };

  const submit = async () => {
    setBanner(null);
    const panBad = !panOk;
    const gstBad = !person && gst === null;
    const gstinBad = !person && gst === "yes" && !gstinOk;
    setPanError(panBad ? (PAN_PATTERN.test(pan) ? OWN_PAN_ERROR : PAN_ERROR) : undefined);
    setGstError(gstBad ? "Choose Yes or No." : undefined);
    setGstinError(gstinBad ? GSTIN_ERROR : undefined);
    const regBad = !regOk;
    if (regBad) setRegError(reg?.error);
    if (panBad || gstBad || gstinBad || regBad || inFlight.current) return;

    inFlight.current = true;
    setBusy(true);
    try {
      const status = await start({
        pan,
        gst_declared: !person && gst === "yes",
        ...(!person && gst === "yes" ? { gstin } : {}),
        consent_version: person ? KYC_INDIVIDUAL_CONSENT_VERSION : KYC_CONSENT_VERSION,
        ...(regFilled && regKind
          ? { business_registration_kind: regKind, business_registration_number: regNumber }
          : {}),
        ...(supersede ? { supersede: true } : {}),
      });
      track("kyc_started", { gst_declared: !person && gst === "yes", supersede });
      if (status.next_action?.type === "digilocker") {
        // The case exists now, so the status screen is next even if the browser never opened.
        toStatus(await openDigiLocker(status.next_action));
      } else {
        toStatus();
      }
    } catch (error) {
      onFailure(error);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const onFailure = (error: unknown) => {
    const { status, code, details } = kycError(error);
    track("kyc_start_failed", { status: status || "network" });
    switch (code) {
      case "pan_unverifiable":
        setPanError("We couldn't find this PAN. Check it and try again.");
        errorFeedback();
        panInput.current?.focus();
        return;
      case "gstin_unverifiable":
        setGstinError("We couldn't find this GSTIN. Check it and try again.");
        errorFeedback();
        gstinInput.current?.focus();
        return;
      case "udyam_unverifiable":
        setRegError("We couldn't find this Udyam number. Check it, or remove it to continue without it.");
        errorFeedback();
        regInput.current?.focus();
        return;
      case "provider_unavailable":
        setBanner("We couldn't reach our verification partner. Nothing was saved. Try again in a few minutes.");
        return;
      case "kyc_unavailable":
        setBanner("Verification is unavailable right now. Please try again later.");
        return;
      case "validation_error": {
        const fields = fieldErrors(details);
        if (fields.consent) return setBlocked({ title: "Please update the app to continue" });
        setPanError(fields.pan);
        setGstinError(fields.gstin);
        setRegError(fields.registration);
        if (fields.other || (!fields.pan && !fields.gstin && !fields.registration)) {
          setBanner("Check your details and try again.");
        }
        return;
      }
      case "consent_outdated":
        // This build has no newer consent text than the one it just sent, so retrying
        // cannot work, and an older text is never offered instead.
        return setBlocked({ title: "Please update the app to continue" });
      case "profile_incomplete": {
        const missing = Array.isArray(details?.missing) ? (details.missing as unknown[]) : [];
        setBanner(
          missing.includes("business_name")
            ? "Your account doesn't have a business name yet. Contact support and we'll add it."
            : "Add your full name in Profile, Personal details, then try again."
        );
        return;
      }
      case "not_merchant":
        return setBlocked({
          title: "Verification is for business accounts",
          body: "Your account isn't set up as a business account.",
        });
      case "case_in_progress":
        toast.info("You already have a verification in progress");
        return toStatus();
      case "already_verified":
        toast.info(person ? "Your ID check has already passed" : "Your business is already verified");
        return toStatus();
      case "invalid_state":
        toast.info("This verification has moved on");
        return toStatus();
      case "erasure_pending":
        toast.info("We're still removing your earlier verification data", {
          message: "Try again in a minute.",
        });
        return;
      case "retry_limit":
        return setBlocked({ title: "Too many attempts", body: retryLimitBody(details), support: true });
      case "rate_limited":
        toast.info("Too many attempts", { message: "Please wait a while, then try again." });
        return;
      default:
        if (status === 0) {
          toast.error("No connection", { message: "Check your internet and try again." });
        } else if (status !== 401) {
          // 401 is the session; the network layer deals with it.
          setBanner("Verification is unavailable right now. Please try again later.");
        }
    }
  };

  // Dev seed: one server failure, answered as a real one would be (once, on mount).
  const seededFailure = useRef(false);
  useEffect(() => {
    if (!design?.failure || seededFailure.current) return;
    seededFailure.current = true;
    const { status, code, details } = design.failure;
    onFailure({ response: { status, data: { error: { code, details } } } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (blocked) {
    // figma/05 2089:30920: the kit Empty state 120 down the body, on the brand tint with the clipboard (every blocked
    // body alike: update the app, not a business, too many attempts).
    return (
      <NonScrollableContainer>
        <SubpageHeader title={person ? "Your details" : "Your business details"} />
        <View style={{ paddingTop: 120 }}>
          <EmptyState
            icon={<ClipboardDocumentIcon color={color.brandText} />}
            title={blocked.title}
            body={blocked.body}
            actionLabel={blocked.support ? "Contact support" : undefined}
            onAction={blocked.support ? () => navigation.navigate("contactUs") : undefined}
          />
        </View>
      </NonScrollableContainer>
    );
  }

  return (
    <NonScrollableContainer>
      <SubpageHeader title={person ? "Your details" : "Your business details"} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          ref={scrollRef}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: SCREEN_GUTTER, paddingTop: 16, paddingBottom: 24, gap: GAP }}
        >
          <Panel style={{ padding: 16, gap: 4 }}>
            <Text tone="dim" fontSize="text-sm">
              Name
            </Text>
            <Text fontWeight="font-semibold" fontSize="text-md" lineHeight={24}>{userDetails?.name?.trim() || "Not set"}</Text>
            {person ? (
              <Text tone="dim" fontSize="text-sm">
                We compare this with the names on your PAN and Aadhaar, so it has to be your name as it is on them.
              </Text>
            ) : (
              <>
                <Text tone="dim" fontSize="text-sm" style={{ marginTop: 8 }}>
                  Business
                </Text>
                <Text fontWeight="font-semibold" fontSize="text-md" lineHeight={24}>{userDetails?.business_name?.trim() || "Not set"}</Text>
                <Text tone="dim" fontSize="text-sm" style={{ marginTop: 8 }}>
                  We compare these with your PAN and GST records. To change them, contact support.
                </Text>
              </>
            )}
          </Panel>

          <Field
            inputRef={panInput}
            label={person ? "Your PAN" : "PAN"}
            hint="10 characters, like ABCDE1234F"
            required
            value={pan}
            maxLength={10}
            error={panError}
            {...ID_INPUT}
            onChangeText={(text) => {
              const value = cleanId(text, 10);
              setPan(value);
              // A server "couldn't find this PAN" clears as soon as the PAN changes; a format
              // error clears once the value is well formed.
              if (panError && (panError !== PAN_ERROR || PAN_PATTERN.test(value))) setPanError(undefined);
            }}
            onBlur={() => {
              if (pan && !panOk) setPanError(PAN_PATTERN.test(pan) ? OWN_PAN_ERROR : PAN_ERROR);
            }}
          />
          {!person && isBusinessPan(pan) ? (
            <Text tone="dim" fontSize="text-sm" style={{ marginTop: -16 }}>
              This looks like a business PAN. You'll share the Aadhaar of the person authorised to act for it.
            </Text>
          ) : null}

          {person ? null : (
          <View>
            <FieldLabel label="Is your business registered for GST?" required />
            <SegmentedChoice
              accessibilityLabel="Is your business registered for GST?"
              options={[
                { value: "yes", label: "Yes" },
                { value: "no", label: "No" },
              ]}
              value={gst}
              onChange={(value) => {
                setGst(value);
                setGstError(undefined);
                // Either way the GSTIN starts empty: "No" must not carry one along.
                setGstin("");
                setGstinError(undefined);
              }}
            />
            <FieldError>{gstError}</FieldError>
          </View>
          )}

          {!person && gst === "yes" ? (
            <>
              <Field
                inputRef={gstinInput}
                label="GSTIN"
                hint="15 characters, like 22ABCDE1234F1Z5"
                required
                value={gstin}
                maxLength={15}
                error={gstinError}
                {...ID_INPUT}
                onChangeText={(text) => {
                  const value = cleanId(text, 15);
                  setGstin(value);
                  if (gstinError && (gstinError !== GSTIN_ERROR || GSTIN_PATTERN.test(value))) {
                    setGstinError(undefined);
                  }
                }}
                onBlur={() => {
                  if (gstin && !gstinOk) setGstinError(GSTIN_ERROR);
                }}
              />
              {panOk && gstinOk && !gstinMatchesPan(gstin, pan) ? (
                <Text
                  tone="warning"
                  fontSize="text-sm"
                  accessibilityLiveRegion="polite"
                  style={{ marginTop: -16 }}
                >
                  This GSTIN doesn't seem to match the PAN you entered. Check both. You can still continue.
                </Text>
              ) : null}
            </>
          ) : null}

          {person ? null : regOpen ? (
            <View>
              <FieldLabel label="Udyam or shop licence (optional)" />
              <SegmentedChoice
                accessibilityLabel="Udyam or shop licence"
                options={[
                  { value: "udyam", label: "Udyam registration" },
                  { value: "shop_licence", label: "Shop licence" },
                ]}
                value={regKind}
                onChange={(value) => {
                  if (value === regKind) return;
                  setRegKind(value);
                  // A Udyam number is not a licence number: switching starts the field empty.
                  setRegNumber("");
                  setRegError(undefined);
                }}
              />
              {reg ? (
                <View style={{ marginTop: density.fieldGap }}>
                  <TextField
                    inputRef={regInput}
                    label={reg.label}
                    hint={reg.hint}
                    value={regNumber}
                    maxLength={reg.maxLength}
                    error={regError}
                    {...ID_INPUT}
                    onChangeText={(text) => {
                      const value = cleanRegistration(text, reg.maxLength);
                      setRegNumber(value);
                      if (regError && (regError !== reg.error || reg.pattern.test(value))) setRegError(undefined);
                    }}
                    onBlur={() => {
                      if (regNumber && !reg.pattern.test(regNumber)) setRegError(reg.error);
                    }}
                  />
                </View>
              ) : null}
              <View style={{ alignItems: "flex-start" }}>
                <Button variant="ghost" size="compact" onPress={closeRegistration}>
                  Remove Udyam or shop licence
                </Button>
              </View>
            </View>
          ) : (
            <View style={{ alignItems: "flex-start" }}>
              <Button variant="ghost" size="compact" onPress={() => setRegOpen(true)}>
                Add Udyam or shop licence (optional)
              </Button>
            </View>
          )}

          <Text tone="body" fontSize="text-sm">
            Next you'll open DigiLocker in a secure browser window to share your Aadhaar. You'll return to
            Renit automatically.
          </Text>
          {/* In the body under the DigiLocker line (2089:30837), no longer in the bar; the effect above scrolls to it. */}
          {banner ? (
            <Text tone="warning" fontSize="text-sm" accessibilityRole="alert" accessibilityLiveRegion="polite">
              {banner}
            </Text>
          ) : null}
        </ScrollView>

        {/* The kit bar in children mode: the button keeps its holder (a `BarAction` can't, see below). */}
        <BottomBar>
          {/* A disabled button takes no touches, so a tap on the greyed one lands here and runs the
              same checks as a submit: it says what is missing instead of doing nothing (ENG-280). */}
          <Pressable onPress={submit} disabled={ready || busy} accessible={false} focusable={false}>
            {/* The `busy` seed is the in-flight look held still: the label, disabled, no spinner (2089:30876). */}
            <Button onPress={submit} loading={busy && !design?.busy} disabled={!ready || busy}>
              {busy ? "Checking your details…" : "Continue to DigiLocker"}
            </Button>
          </Pressable>
        </BottomBar>
      </KeyboardAvoidingView>
    </NonScrollableContainer>
  );
}
