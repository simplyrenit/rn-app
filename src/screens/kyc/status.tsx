import { openDigiLocker, useKycBadgeSync, useKycStatus, useResumeKyc, useWithdrawKyc } from "@/backend/kyc";
import { Button, EmptyState, SectionHeader, Skeleton, SubpageHeader, Text } from "@/components/core";
// By path, not the barrel: the kit bar is a newer piece than the barrel mocks some tests carry.
import { BottomBar } from "@/components/core/bottom-bar";
import { useButtonLabelColor } from "@/components/core/button";
import { NonScrollableContainer } from "@/components/core/non-scrollable-container";
import { TextButton } from "@/components/booking/parts";
import { KycChip } from "@/components/kyc/kyc-chip";
import { useGlobalContext } from "@/context/global-context";
import { SCREEN_GUTTER, radius, space } from "@/lib/design-tokens";
import { track } from "@/lib/events";
import { successFeedback } from "@/lib/haptics";
import { bookingToResume, forgetBookingToResume, type BookingToResume } from "@/lib/id-check";
import { hasVerificationData, kycChecks, kycError, kycStateCopy, kycValidity } from "@/lib/kyc";
import { useTheme } from "@/lib/theme";
import { toast } from "@/lib/toast";
import { RouteProps, useTypedNavigation } from "@/lib/types";
import { StackActions, useFocusEffect, useIsFocused, useRoute } from "@react-navigation/native";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, AppState, RefreshControl, ScrollView, View } from "react-native";
import { CheckCircleIcon } from "react-native-heroicons/outline";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const STEPS = [
  "We check your details with our verification partner.",
  "Our team reviews your case.",
  "We notify you of the result.",
];

// After DigiLocker the status moves on by itself within seconds, so it is read every 3 seconds
// for this long. A status that waits on a reviewer is never polled: a push announces it.
const POLL_FOR = 30_000;
const movesOn = (status: string | undefined) => status === "pending" || status === "action_required";
// figma/05 2089:30955 / 31007 / 31055: a 56 chip with a 28 icon.
const CHIP = 56;
const CHIP_ICON = 28;
// The hand-drawn link bar (30955, REVIEW b2-07 still open): 12 above the links and the frame's 21 strip below them.
const LINK_BAR_TOP = 12;
const LINK_BAR_BOTTOM = 21;
// 2172:31760 draws the body's Re-verify 56 high with a 14/21 Bold label (the bar's Primary is 52 with 16/24 SemiBold).
const REVERIFY_HEIGHT = 56;

function ReverifyLabel() {
  const labelColor = useButtonLabelColor();
  return (
    <Text fontSize="text-sm" fontWeight="font-bold" lineHeight={21} style={{ color: labelColor }}>
      Re-verify
    </Text>
  );
}

/**
 * One screen for every verification state: where the Profile card and the status push lead,
 * and where the merchant continues, starts over or removes their data.
 *
 * It renders only what the status endpoint returns. An answer served from the server's cache
 * (`stale`) looks exactly like a fresh one; nothing a link or a push claims is ever shown.
 * Coming back from DigiLocker (`justReturned`) only starts a short spell of polling.
 */
export default function KycStatusScreen() {
  const navigation = useTypedNavigation();
  const insets = useSafeAreaInsets();
  const { color } = useTheme();
  const { userDetails } = useGlobalContext();
  const route = useRoute<RouteProps<"KycStatus">>();
  // Dev only (ENG-430, the ENG-428 route-param seed): `still` draws the live line's spinner as a still dot and keeps the
  // line up past the 30 s window, so two screenshots match (2089:30955). Polling itself is unchanged. `resumeTo` stands
  // in for the price screen the app kept for the approval push (2186:32051), so no fixture writes AsyncStorage. Release
  // builds constant-fold `__DEV__`, so the seed is never read there.
  const design = __DEV__
    ? (route.params as { design?: { still?: true; resumeTo?: BookingToResume } } | undefined)?.design
    : undefined;
  const still = design?.still === true;
  const justReturned = route.params?.justReturned === true;
  // Opened from a price screen (ENG-351): the way out is back to it, with its dates. Also when the price screen is
  // right under this one without the param: the approval push and the return link open this screen with params of
  // their own, which replace `source`.
  const navState = navigation.getState?.();
  const below = navState ? navState.routes[navState.index - 1]?.name : undefined;
  // ENG-449: a listing whose publish was locked on the ID check is returned to the same way.
  const from =
    route.params?.source ?? (below === "ReviewAndBook" ? "booking" : below === "ListPreview" ? "listing" : undefined);
  const fromBooking = from !== undefined;
  const backLabel = from === "listing" ? "Back to your listing" : "Back to your booking";
  // From a price screen or a listing the intro is pushed: `navigate` would jump back to an older intro under that
  // screen and drop it, with its product and dates.
  const openIntro = (extra: { supersede?: true } = {}) => {
    const params = { source: from ?? ("profile" as const), ...extra };
    if (fromBooking) navigation.dispatch(StackActions.push("KycIntro", params));
    else navigation.navigate("KycIntro", params);
  };
  // When the current polling window opened; null outside one.
  const [pollingSince, setPollingSince] = useState<number | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const { data, error, isLoading, refetch } = useKycStatus(pollingSince !== null);
  const focused = useIsFocused();
  const resume = useResumeKyc();
  const withdraw = useWithdrawKyc();
  const [refreshing, setRefreshing] = useState(false);
  // From the request until the DigiLocker session has closed, so a second tap does nothing.
  // `resuming` drives the buttons; the ref is the guard, because two taps in one frame both see
  // the state from before the first one.
  const [resuming, setResuming] = useState(false);
  const resumeInFlight = useRef(false);
  // Anyone who is not a business account takes the ID check (D-40, ENG-351): rn-api picks it by account type.
  const person = userDetails?.account_type !== "merchant";
  const signedIn = Boolean(userDetails);
  useKycBadgeSync(data);

  const status = data?.kyc_status;
  // ENG-447: opened by the approval push, not from a price screen: the one the customer left, if the app kept it.
  const [resumeTo, setResumeTo] = useState<BookingToResume | null>(null);
  const username = userDetails?.username;
  useEffect(() => {
    // A price screen still in the stack is the way back already (its own "Back to your booking").
    if (fromBooking || status !== "verified" || navState?.routes.some((r) => r.name === "ReviewAndBook")) return;
    let live = true;
    const kept = design?.resumeTo ? Promise.resolve(design.resumeTo) : bookingToResume(username);
    void kept.then((params) => live && setResumeTo(params));
    return () => {
      live = false;
    };
  }, [fromBooking, status, username]);
  const reason = data?.reason_code ?? null;
  const latestStatus = useRef(status);
  latestStatus.current = status;

  const startPolling = useCallback(() => {
    setTimedOut(false);
    setPollingSince(Date.now());
  }, []);

  // The status may have moved while the merchant was elsewhere (a reviewer decided). Leaving
  // the screen closes any polling window.
  useFocusEffect(
    useCallback(() => {
      if (signedIn) void refetch(); // `refetch` ignores the query's `enabled`
      return () => setPollingSince(null);
    }, [refetch, signedIn])
  );

  // Back from DigiLocker. The flag is cleared so that the next return opens a new window.
  useEffect(() => {
    if (!justReturned) return;
    startPolling();
    navigation.setParams({ justReturned: false });
  }, [justReturned, navigation, startPolling]);

  // Leaving the app closes the window too; coming back to checks still running opens one.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (next) => {
      if (next !== "active") setPollingSince(null);
      else if (latestStatus.current === "pending" && navigation.isFocused()) startPolling();
    });
    return () => subscription.remove();
  }, [navigation, startPolling]);

  // While the automated checks run the status is about to move again, so `pending` in view
  // opens a window, however it was learned (on arriving, or from a refresh). The window ends
  // when the status stops being one that moves on by itself, or after 30 s.
  useEffect(() => {
    setTimedOut(false);
    if (status === "pending" && focused) startPolling();
    else if (status && !movesOn(status)) setPollingSince(null);
  }, [status, focused, startPolling]);
  useEffect(() => {
    if (pollingSince === null || still) return;
    const timer = setTimeout(() => {
      setPollingSince(null);
      if (movesOn(latestStatus.current)) {
        track("kyc_poll_timeout");
        setTimedOut(true);
      }
    }, POLL_FOR);
    return () => clearTimeout(timer);
  }, [pollingSince, still]);
  const previous = useRef<string | undefined>();
  // Counted each time the screen comes into view, and again when the status changes under it.
  useEffect(() => {
    if (!status || !focused) return;
    track("kyc_status_viewed", reason ? { status, reason_code: reason } : { status });
    if (status === "verified" && previous.current && previous.current !== "verified") successFeedback();
    previous.current = status;
  }, [status, reason, focused]);

  const toProfile = () => navigation.navigate("MainTabs", { screen: "Profile" });
  const support = () => navigation.navigate("contactUs");

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await refetch();
    } finally {
      setRefreshing(false);
    }
  };

  const onResume = async () => {
    if (resumeInFlight.current) return;
    resumeInFlight.current = true;
    setResuming(true);
    setPollingSince(null); // a window still open belongs to the previous attempt
    try {
      const answer = await resume();
      track("kyc_resumed");
      if (answer.next_action?.type === "digilocker") {
        if (await openDigiLocker(answer.next_action)) startPolling();
      } else {
        // No link means the consent has already reached us: the status will move on by itself.
        startPolling();
      }
    } catch (failure) {
      const { status: http, code } = kycError(failure);
      if (code === "invalid_state" || code === "not_merchant") {
        toast.info("This verification has moved on");
        void refetch();
      } else if (code === "provider_unavailable") {
        toast.error("We couldn't reach our verification partner", { message: "Try again in a few minutes." });
      } else if (http === 0) {
        toast.error("No connection", { message: "Check your internet and try again." });
      } else if (http !== 401) {
        toast.error("Verification is unavailable right now", { message: "Please try again later." });
      }
    } finally {
      resumeInFlight.current = false;
      setResuming(false);
    }
  };

  const onStartOver = () =>
    Alert.alert(
      "Start over?",
      "We'll cancel this verification and you'll enter your details again. Your details aren't kept, so you'll type them again.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Start over",
          onPress: () => {
            track("kyc_start_over");
            openIntro({ supersede: true });
          },
        },
      ]
    );

  const onWithdraw = () => {
    const hadBadge = data?.business_verified === true;
    Alert.alert(
      "Remove your verification data?",
      person
        ? "We'll delete the details we hold for your ID check, including your Aadhaar record. You can't book until you check again."
        : // A badge the re-check already took off (ENG-348) is not "removed" again.
          `We'll delete the details we hold for your verification, including your Aadhaar record.${
            hadBadge ? " Your Verified business badge will be removed." : ""
          } You can verify again later.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: async () => {
            try {
              await withdraw.mutateAsync();
              track("kyc_withdrawn");
              toast.success(
                "Verification data removed",
                person
                  ? { message: "You can check your ID again any time." }
                  : hadBadge
                    ? { message: "Your badge has been removed." }
                    : undefined
              );
            } catch {
              // Nothing is shown as removed unless the server said so.
              toast.error("We couldn't remove your data", { message: "Check your connection and try again." });
            }
          },
        },
      ]
    );
  };

  const toBooking = () => (navigation.canGoBack() ? navigation.goBack() : toProfile());
  const header = (
    <SubpageHeader
      title={person ? "ID check" : "Business verification"}
      onBack={fromBooking ? toBooking : toProfile}
      backLabel={fromBooking ? backLabel : "Back to Profile"}
    />
  );

  if (!data) {
    const http = error ? kycError(error).status : null;
    return (
      <NonScrollableContainer>
        {header}
        {isLoading || http === null ? (
          <View style={{ paddingHorizontal: SCREEN_GUTTER, paddingTop: space.xl, gap: space.md }}>
            <Skeleton width={56} height={56} borderRadius={28} />
            <Skeleton width="70%" height={26} />
            <Skeleton width="100%" height={18} />
            <Skeleton width="85%" height={18} />
          </View>
        ) : http === 403 ? (
          <EmptyState
            variant="error"
            title="Verification is for business accounts"
            body="Your account isn't set up as a business account."
          />
        ) : http === 404 ? (
          <EmptyState title="Verification isn't available yet" body="Please check back soon." />
        ) : (
          <EmptyState
            variant="error"
            title="We couldn't load your verification status"
            body="Check your connection and try again."
            actionLabel="Try again"
            onAction={() => void refetch()}
          />
        )}
      </NonScrollableContainer>
    );
  }

  const copy = kycStateCopy(data.kyc_status, reason, person, data.valid_months);
  // ENG-446: the check in force, what it covered, and Re-verify from 30 days before expiry.
  const validity = kycValidity(data);
  const primary =
    copy.ctaKind === "resume"
      ? onResume
      : copy.ctaKind === "start"
      ? () => openIntro()
      : copy.ctaKind === "profile"
      ? () => userDetails && navigation.navigate("UserDetail", { id: userDetails.username })
      : copy.ctaKind === "support"
      ? support
      : undefined;
  // 1: automated checks, 2: a person reviews, 3: the result.
  const step = data.kyc_status === "pending" ? 0 : data.kyc_status === "in_review" ? 1 : null;

  // The bar per state (b2-07 is open, so each state is drawn as its frame draws it). One bar primary at most: back to
  // the booking or listing once the check has passed from one (32098), else the price screen the approval push left
  // (ENG-447, 32051), else the state's own button. With a primary, the kit CTA+Text bar carries "Questions?" and Remove
  // is a body link (31007, 31055); without one, a link bar carries both (30955). While Re-verify is offered it is the
  // body's primary and the bar's is drawn outlined (ENG-446, 2172:31760).
  const backToBooking = fromBooking && data.kyc_status === "verified";
  const continueBooking = !fromBooking && resumeTo !== null && data.kyc_status === "verified";
  const outline = data.can_reverify ? ("outline" as const) : undefined;
  const stateAction = primary && copy.cta ? { label: copy.cta, onPress: primary } : null;
  const barPrimary = backToBooking
    ? {
        label: backLabel,
        onPress: () => {
          if (from === "booking") forgetBookingToResume();
          toBooking();
        },
        variant: outline,
      }
    : continueBooking
    ? {
        label: "Continue your booking",
        // `navigate` returns to that price screen if it is still in the stack, or opens it again with its dates.
        onPress: () => {
          forgetBookingToResume();
          if (resumeTo) navigation.navigate("ReviewAndBook", resumeTo);
        },
        variant: outline,
      }
    : stateAction
    ? { ...stateAction, loading: copy.ctaKind === "resume" && resuming, disabled: resuming, variant: outline }
    : null;
  // The state's own button when the bar's primary is a way back (a business verified from a booking).
  const bodyStateAction = (backToBooking || continueBooking) && stateAction;
  const supportLink = copy.ctaKind !== "support" ? { label: "Questions? Contact support", onPress: support } : null;
  const removeLink = hasVerificationData(data) ? (
    <TextButton
      label="Remove my verification data"
      tone="danger"
      align={barPrimary ? "start" : "center"}
      onPress={onWithdraw}
      loading={withdraw.isLoading}
      disabled={withdraw.isLoading}
      accessibilityHint="Deletes the details we hold for your verification"
    />
  ) : null;

  return (
    <NonScrollableContainer>
      {header}
      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={{ paddingHorizontal: SCREEN_GUTTER, paddingTop: 16, paddingBottom: 24, gap: 24 }}
      >
        <View style={{ gap: 16 }}>
          <KycChip icon={copy.icon} tone={copy.tone} size={CHIP} iconSize={CHIP_ICON} />
          <View style={{ gap: 8 }}>
            <Text role="screenTitle" accessibilityRole="header" accessibilityLiveRegion="polite">
              {copy.title}
            </Text>
            <Text tone="body" fontSize="text-sm">
              {copy.body}
            </Text>
          </View>
          {pollingSince !== null && movesOn(status) ? (
            // The spinner says this line is live: without it, it read as a label stuck on screen.
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              {still ? (
                // The frame's Spinner: a 16 ring (inner radius 82%, so 1.44 thick) drawn 0–270° from three o'clock,
                // i.e. open over the top-right quarter. A border ring with its top side clear, turned 45°.
                <View
                  style={{
                    width: 16,
                    height: 16,
                    borderRadius: radius.full,
                    borderWidth: 1.44,
                    borderColor: color.textDim,
                    borderTopColor: "transparent",
                    transform: [{ rotate: "45deg" }],
                  }}
                />
              ) : (
                <ActivityIndicator size="small" color={color.textDim} />
              )}
              <Text tone="dim" fontSize="text-sm" style={{ flex: 1 }} accessibilityLiveRegion="polite">
                Checking where things stand…
              </Text>
            </View>
          ) : timedOut ? (
            <Text tone="dim" fontSize="text-sm" accessibilityLiveRegion="polite">
              {status === "pending"
                ? "We're still working on it. We'll notify you when it's done. You can also check here any time."
                : "If you've just finished DigiLocker, it can take a minute to show up. Pull down to refresh."}
            </Text>
          ) : null}
        </View>

        {validity ? (
          // 2172:31760: 14/20 rows 4 apart; each check a 16 check-circle 6 from its word.
          <View style={{ gap: 4 }}>
            {validity.verifiedOn ? <Text fontSize="text-sm">Verified on {validity.verifiedOn}</Text> : null}
            <Text fontSize="text-sm">Valid until {validity.validUntil}</Text>
            {kycChecks(data, person).map((check) => (
              <View
                key={check}
                style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
                accessible
                accessibilityLabel={`${check} checked`}
              >
                <CheckCircleIcon size={16} color={color.textBody} />
                <Text tone="body" fontSize="text-sm" style={{ flex: 1 }}>
                  {check}
                </Text>
              </View>
            ))}
            {validity.soon ? (
              <Text tone="warning" fontSize="text-sm">
                Expires in {validity.daysLeft} {validity.daysLeft === 1 ? "day" : "days"}.
                {data.can_reverify ? " Re-verify now; your current check stays valid until the new one is decided." : ""}
              </Text>
            ) : null}
          </View>
        ) : null}

        {data.can_reverify ? (
          <Button
            style={{ minHeight: REVERIFY_HEIGHT }}
            accessibilityLabel="Re-verify"
            onPress={() =>
              fromBooking ? openIntro() : navigation.navigate("KycIntro", { source: "reverify" })
            }
          >
            <ReverifyLabel />
          </Button>
        ) : null}

        {step !== null ? (
          <View style={{ paddingTop: 8, gap: 8 }}>
            <SectionHeader title="What happens next" gutter={false} flush />
            {STEPS.map((text, index) => (
              <Text
                key={text}
                fontSize="text-sm"
                tone={index === step ? "default" : "dim"}
                fontWeight={index === step ? "font-semibold" : "font-normal"}
                accessibilityLabel={index === step ? `Now: ${text}` : text}
              >
                {index + 1}. {text}
              </Text>
            ))}
          </View>
        ) : null}

        {/* Start over always stays in the body (action_required; no frame). */}
        {bodyStateAction || copy.secondary === "start_over" ? (
          <View style={{ gap: 8 }}>
            {bodyStateAction ? (
              <Button variant="outline" onPress={bodyStateAction.onPress} disabled={resuming}>
                {bodyStateAction.label}
              </Button>
            ) : null}
            {copy.secondary === "start_over" ? (
              <Button variant="outline" onPress={onStartOver} disabled={resuming}>
                Start over
              </Button>
            ) : null}
          </View>
        ) : null}

        {barPrimary ? removeLink : null}
      </ScrollView>

      {barPrimary ? (
        <BottomBar layout="cta-text" primary={barPrimary} secondary={supportLink ?? undefined} />
      ) : supportLink || removeLink ? (
        <BottomBar style={{ paddingTop: LINK_BAR_TOP, paddingBottom: LINK_BAR_BOTTOM + insets.bottom }}>
          {supportLink ? <TextButton label={supportLink.label} onPress={supportLink.onPress} /> : null}
          {removeLink}
        </BottomBar>
      ) : null}
    </NonScrollableContainer>
  );
}
