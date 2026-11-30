import { useKycStatus, useSubmitDrivingLicence } from "@/backend/kyc";
import { BottomBar, Button, EmptyState, SubpageHeader, Text, TextField } from "@/components/core";
import { CheckBox } from "@/components/core/checkbox";
import { Notice } from "@/components/booking/parts";
import { KycChip } from "@/components/kyc/kyc-chip";
import { NonScrollableContainer } from "@/components/core/non-scrollable-container";
import { SCREEN_GUTTER, density } from "@/lib/design-tokens";
import {
  DL_ERROR,
  DL_PATTERN,
  DOB_ERROR,
  cleanDl,
  dlClasses,
  dlFieldErrors,
  dlResult,
  dobInput,
  dobIso,
} from "@/lib/driving-licence";
import { errorFeedback } from "@/lib/haptics";
import { kycError } from "@/lib/kyc";
import { KYC_DL_CONSENT_LINE, KYC_DL_CONSENT_VERSION } from "@/lib/kyc-consent";
import { toast } from "@/lib/toast";
import { DrivingLicence, RouteProps, useTypedNavigation } from "@/lib/types";
import { StackActions, useRoute } from "@react-navigation/native";
import React, { useRef, useState } from "react";
import { useQueryClient } from "react-query";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from "react-native";

const DL_INPUT = {
  autoCapitalize: "characters",
  autoCorrect: false,
  autoComplete: "off",
  textContentType: "none",
  importantForAutofill: "no",
} as const;

/**
 * ENG-448: the driving licence check, for renting a motor vehicle. The DL number, the date of birth and the one-line
 * consent; the vendor answers in the request, so the result is shown here. Pushed over the price screen or Profile,
 * and every way out is Back to it: the price screen reads the status and the quote again when it is in view again.
 *
 * The number and date of birth live in this component's state and nowhere else: not in route params, storage, the
 * query cache, an event or a log line (the network log redacts both keys). It sends no analytics event: rn-api's
 * catalogue has none for it, and drops a name it does not list.
 */
export default function KycDrivingLicenceScreen() {
  const navigation = useTypedNavigation();
  const route = useRoute<RouteProps<"KycDrivingLicence">>();
  const { data: status } = useKycStatus();
  const submitDl = useSubmitDrivingLicence();
  const queryClient = useQueryClient();
  const fromBooking = route.params?.source === "booking";

  const [dl, setDl] = useState("");
  const [dob, setDob] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [dlError, setDlError] = useState<string | undefined>();
  const [dobError, setDobError] = useState<string | undefined>();
  const [banner, setBanner] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  // The answer to this screen's submit. Before one, a check waiting for review, in force, or refused is shown instead
  // of the form, so the decision push (which opens this screen) shows the decision; "Try again" then opens the form.
  const [answer, setAnswer] = useState<DrivingLicence | null | undefined>(undefined);
  const [form, setForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const dlInput = useRef<TextInput>(null);
  const dobField = useRef<TextInput>(null);

  const dlOk = DL_PATTERN.test(dl);
  const iso = dobIso(dob);
  const ready = dlOk && iso !== null && agreed;
  const saved = status?.driving_licence;
  const decided = !!saved && (saved.state === "awaiting_review" || saved.state === "rejected" || dlClasses(saved).length > 0);
  const shown = answer !== undefined ? answer : !form && decided ? saved : undefined;

  const submit = async () => {
    setBanner(null);
    setDlError(dlOk ? undefined : DL_ERROR);
    setDobError(iso ? undefined : DOB_ERROR);
    if (dlOk && iso && !agreed) setBanner("Tick the box to agree to the check.");
    if (!dlOk || !iso || !agreed || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const next = await submitDl({ dl_number: dl, dob: iso, consent_version: KYC_DL_CONSENT_VERSION });
      setAnswer(next.driving_licence ?? null);
    } catch (error) {
      onFailure(error);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const onFailure = (error: unknown) => {
    const { status: http, code, details } = kycError(error);
    switch (code) {
      case "identity_required":
        // The licence is checked against the ID check's name: that comes first, over the same screen underneath.
        toast.info("Check your ID first", { message: "Your driving licence is checked against it." });
        // Where the ID check stands: one in review or waiting opens its status, not a new form.
        navigation.dispatch(
          !status || status.kyc_status === "none"
            ? StackActions.replace("KycIntro", { source: fromBooking ? "booking" : status?.reason_code === "kyc_expired" ? "reverify" : "profile" })
            : StackActions.replace("KycStatus", fromBooking ? { source: "booking" } : undefined)
        );
        return;
      case "licence_in_review":
        // ENG-471: a check is already waiting for review (another device, or a stale status). Nothing was sent to the
        // vendor; show where it stands, as for a submit that went to review.
        setAnswer({ state: "awaiting_review", classes: [], valid_until: null });
        queryClient.invalidateQueries(["kyc", "status"]);
        return;
      case "already_verified":
        toast.info("Your driving licence is already verified");
        queryClient.invalidateQueries(["kyc", "status"]);
        navigation.goBack();
        return;
      case "validation_error": {
        const fields = dlFieldErrors(details);
        if (fields.consent) return setBlocked(true);
        if (fields.dl) setDlError(DL_ERROR);
        if (fields.dob) setDobError(DOB_ERROR);
        if (fields.dl) dlInput.current?.focus();
        else if (fields.dob) dobField.current?.focus();
        if (fields.other || (!fields.dl && !fields.dob)) setBanner("Check your details and try again.");
        errorFeedback();
        return;
      }
      case "consent_outdated":
        // This build has no newer consent line than the one it just sent.
        return setBlocked(true);
      case "provider_unavailable":
        setBanner("We couldn't reach our verification partner. Nothing was saved. Try again in a few minutes.");
        return;
      case "rate_limited":
      case "retry_limit":
        toast.info("Too many attempts", { message: "Please wait a while, then try again." });
        return;
      case "erasure_pending":
        setBanner("Your earlier verification data is still being removed. Try again in a few minutes.");
        return;
      default:
        if (http === 0) {
          toast.error("No connection", { message: "Check your internet and try again." });
        } else if (http !== 401) {
          // 401 is the session; the network layer deals with it.
          setBanner("Verification is unavailable right now. Please try again later.");
        }
    }
  };

  const header = <SubpageHeader title="Driving licence" />;

  if (blocked) {
    return (
      <NonScrollableContainer>
        {header}
        <EmptyState variant="error" title="Please update the app to continue" />
      </NonScrollableContainer>
    );
  }

  if (shown !== undefined) {
    const result = dlResult(shown);
    // ENG-448 has no 2.1 frame: drawn as kyc-status 2089:31007 (verified) / 31055 (rejected): the 56 chip with its 28
    // icon, the 20/28 title 16 under it and the 14/20 body 8 under that, and the action as the bar's primary.
    const chip =
      shown?.state === "awaiting_review"
        ? ({ icon: "clock", tone: "info" } as const)
        : result.ok
          ? ({ icon: "shield-solid", tone: "brand" } as const)
          : ({ icon: "exclamation", tone: "warning" } as const);
    const done = fromBooking ? "Back to your booking" : "Done";
    return (
      <NonScrollableContainer>
        {header}
        <ScrollView contentContainerStyle={{ paddingHorizontal: SCREEN_GUTTER, paddingTop: 16, paddingBottom: 24, gap: 16 }}>
          <KycChip icon={chip.icon} tone={chip.tone} size={56} iconSize={28} />
          <View style={{ gap: 8 }}>
            <Text role="screenTitle" accessibilityRole="header" accessibilityLiveRegion="polite">
              {result.title}
            </Text>
            <Text tone="body" fontSize="text-sm">
              {result.body}
            </Text>
          </View>
        </ScrollView>
        <BottomBar
          layout={result.renew ? "cta-text" : "full-cta"}
          primary={{
            label: result.renew ? "Check again" : result.ok ? done : "Try again",
            // Try again or Check again (ENG-470, the last 30 days): back to the form, with what was typed still in it.
            onPress:
              result.ok && !result.renew
                ? () => navigation.goBack()
                : () => {
                    setAnswer(undefined);
                    setForm(true);
                  },
          }}
          secondary={result.renew ? { label: done, onPress: () => navigation.goBack() } : undefined}
        />
      </NonScrollableContainer>
    );
  }

  return (
    <NonScrollableContainer>
      {header}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        {/* ENG-448 has no 2.1 frame: the form is drawn as kyc-details 2089:30754, a column 24 apart (the kit TextField's
            own 18 under itself is cancelled so the column's gap applies), and the consent as kyc-intro 2089:30670. */}
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: SCREEN_GUTTER, paddingTop: 16, paddingBottom: 24, gap: 24 }}
        >
          <Text tone="body" fontSize="text-sm">
            Renting a vehicle needs a driving licence for it. We check yours once, against your ID check.
          </Text>
          <View style={{ marginBottom: -density.fieldGap }}>
            <TextField
              inputRef={dlInput}
              label="Driving licence number"
              hint="As printed on your licence"
              required
              value={dl}
              // Room for a pasted number with its separators; cleanDl strips them and caps the length.
              maxLength={24}
              error={dlError}
              {...DL_INPUT}
              onChangeText={(text) => {
                const value = cleanDl(text);
                setDl(value);
                if (dlError && DL_PATTERN.test(value)) setDlError(undefined);
              }}
              onBlur={() => {
                if (dl && !dlOk) setDlError(DL_ERROR);
              }}
            />
          </View>
          <View style={{ marginBottom: -density.fieldGap }}>
            <TextField
              inputRef={dobField}
              label="Date of birth"
              hint="DD/MM/YYYY"
              placeholder="DD/MM/YYYY"
              required
              value={dob}
              maxLength={10}
              keyboardType="number-pad"
              autoComplete="off"
              importantForAutofill="no"
              error={dobError}
              onChangeText={(text) => {
                const value = dobInput(text);
                setDob(value);
                if (dobError && dobIso(value)) setDobError(undefined);
              }}
              onBlur={() => {
                if (dob && !iso) setDobError(DOB_ERROR);
              }}
            />
          </View>
          <View style={{ gap: 8 }}>
            {/* 30670 "Consent tick": a 24 box, the sentence 12 right of it and level with its top. The 44 target centres
                the box 10 down and ends 10 past it: the row starts 10 higher, the sentence 10 lower, 2 after the target. */}
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 2, marginTop: -10 }}>
              <CheckBox
                size={24}
                offLine="brandPanelLine"
                checked={agreed}
                onPress={() => setAgreed((value) => !value)}
                accessibilityLabel={KYC_DL_CONSENT_LINE}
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
                {KYC_DL_CONSENT_LINE}
              </Text>
            </View>
            <Text tone="dim" fontSize="text-xs">
              Version {KYC_DL_CONSENT_VERSION}
            </Text>
          </View>
        </ScrollView>

        {/* The kit bar in children mode: the button keeps its holder (a `BarAction` can't, see below), as kyc/details. */}
        <BottomBar>
          {/* Notice sets no live region, so the wrapper keeps every submit failure announced as the old Text did. */}
          {banner ? (
            <View accessibilityLiveRegion="polite">
              <Notice tone="warning">{banner}</Notice>
            </View>
          ) : null}
          {/* A tap on the greyed button lands here and says what is missing instead of doing nothing (ENG-280). */}
          <Pressable onPress={submit} disabled={ready || busy} accessible={false} focusable={false}>
            <Button onPress={submit} loading={busy} disabled={!ready || busy}>
              {busy ? "Checking your licence…" : "Verify driving licence"}
            </Button>
          </Pressable>
        </BottomBar>
      </KeyboardAvoidingView>
    </NonScrollableContainer>
  );
}
