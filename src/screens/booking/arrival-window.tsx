import {
  bookingQueryKey,
  fetchWindows,
  requestWindowChange,
  setWindow,
  useBooking,
} from "@/backend/bookings";
import { BookingLoadError, BookingLoading, BottomBar, Notice } from "@/components/booking/parts";
import { Button, Chip, SubpageHeader, Text } from "@/components/core";
import { CheckBox } from "@/components/core/checkbox";
import { NonScrollableContainer } from "@/components/core/non-scrollable-container";
import { apiError } from "@/lib/api-error";
import {
  bookingLabel,
  clock,
  TimeWindow,
  windowErrorText,
  windowHeading,
  nightOf,
  windowLabel,
} from "@/lib/booking";
import { byRenit } from "@/lib/delivery";
import { SCREEN_GUTTER } from "@/lib/design-tokens";
import { toast } from "@/lib/toast";
import { RouteProps, useTypedNavigation } from "@/lib/types";
import { useRoute } from "@react-navigation/native";
import React, { useRef, useState } from "react";
import { ScrollView, View, useWindowDimensions } from "react-native";
import { useQuery, useQueryClient } from "react-query";

/**
 * BK-07, "When will you collect it?": the one-hour windows left on the first
 * day, inside the shop's hours (Renit's courier: any hour it can run, ENG-408,
 * a night slot marked "Fri night"). The first pick is one tap and the shop does
 * not have to answer it; a courier pick can say "OK if it arrives early". Once a
 * window is set, the same screen asks the shop to change it: a request they can
 * accept or decline, and nothing moves until then.
 */
export default function ArrivalWindowScreen() {
  const { params } = useRoute<RouteProps<"BookingWindow">>();
  const navigation = useTypedNavigation();
  const queryClient = useQueryClient();
  const bookingQuery = useBooking(params.number);
  const booking = bookingQuery.data;
  const windowsQuery = useQuery(["booking-windows", params.number], () => fetchWindows(params.number), {
    staleTime: 0,
  });

  // ENG-430 design seed (dev builds only; a release build folds `__DEV__` to false and never reads it): `picked` starts
  // the pick at that window's `start`, as a tap would (2089:34317, 34379). Without it nothing changes.
  const design = __DEV__ ? (params as { design?: { picked?: string } } | undefined)?.design : undefined;
  const [picked, setPicked] = useState<string | null>(design?.picked ?? null);
  // 2089:34317 "Time windows (radio)": two columns 12 apart across the body's width.
  const { width } = useWindowDimensions();
  const column = (width - 2 * SCREEN_GUTTER - 12) / 2;
  const [earlyOk, setEarlyOk] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  const header = <SubpageHeader title={bookingLabel(params.number)} />;

  if (!booking || !windowsQuery.data) {
    const failed = bookingQuery.isError || windowsQuery.isError;
    return (
      <NonScrollableContainer>
        {header}
        {failed ? (
          <BookingLoadError
            error={bookingQuery.error ?? windowsQuery.error}
            what="the arrival times"
            onRetry={() => {
              void bookingQuery.refetch();
              void windowsQuery.refetch();
            }}
          />
        ) : (
          <BookingLoading label="Loading the arrival times" />
        )}
      </NonScrollableContainer>
    );
  }

  const { day, windows } = windowsQuery.data;
  const heading = windowHeading(booking, day);
  // A window is already set: this is a request to change it, not a pick.
  const changing = booking.window !== null;
  const waiting = booking.window_request !== null && !booking.window_request.expired;
  const choice = windows.find((w) => w.start === picked) ?? null;
  // ENG-408: only on the first pick of a courier booking, and only for a slot the rider can come early for.
  const early = !changing && byRenit(booking) && choice?.early_from ? choice.early_from : null;

  const save = async () => {
    if (!choice || busy.current) return;
    busy.current = true;
    setSaving(true);
    setError(null);
    try {
      const next = changing
        ? await requestWindowChange(params.number, choice.start)
        : await setWindow(params.number, choice.start, Boolean(early) && earlyOk);
      queryClient.setQueryData(bookingQueryKey(params.number), next);
      if (changing) {
        // B1: on a courier booking only Renit's desk answers a change (O12).
        toast.success(byRenit(booking) ? "Asked Renit" : "Asked the shop", { message: "Your time stays as it is until they accept." });
      } else {
        toast.success("Arrival time set");
      }
      navigation.goBack();
    } catch (failure) {
      const problem = apiError(failure);
      setError(windowErrorText(problem));
      // The list or the booking has moved on: a taken slot, or a window set from elsewhere.
      if (problem && problem.status > 0) {
        setPicked(null);
        void windowsQuery.refetch();
        void bookingQuery.refetch();
      }
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  const label = choice ? windowLabel(choice) : null;

  return (
    <NonScrollableContainer>
      {header}
      <ScrollView
        showsVerticalScrollIndicator={false}
        // The frames' body: 16 over the heading, 24 under the last block, 24 between blocks.
        contentContainerStyle={{ paddingHorizontal: SCREEN_GUTTER, paddingTop: 16, paddingBottom: 24, gap: 24 }}
      >
        <View style={{ gap: 8 }}>
          <Text role="screenTitle" accessibilityRole="header">
            {changing ? "Change your arrival time" : heading.title}
          </Text>
          <Text fontSize="text-sm" tone="body">
            {heading.sub}
          </Text>
        </View>

        {windows.length === 0 ? (
          // 2089:34444: a warning notice, with the kit warning glyph.
          <Notice tone="warning">
            No arrival times are left on this day. Contact Renit from your profile and we will set one with the shop.
          </Notice>
        ) : (
          <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 12, rowGap: 8 }}>
            {windows.map((slot: TimeWindow) => (
              // The kit Chip is the frame's Window (40 high, r12); the hitSlop makes the 44pt target. Given the column's
              // width the chip drops its 16 side padding, so "11:00 am – 12:00 pm" stays on one line at 360 dp too
              // (2089:34317). A night slot says whose night it is in the one label, which may wrap: it keeps the padding.
              // A fixed-width chip starts its label at the frame's x17 (ENG-432's align="start", ENG-440-B), which also
              // keeps it on one line; a night chip stays centred and may wrap.
              <View key={slot.start} style={{ width: column, opacity: waiting ? 0.5 : 1 }}>
                <Chip
                  width={nightOf(slot.start) ? undefined : column}
                  align={nightOf(slot.start) ? undefined : "start"}
                  label={windowLabel(slot)}
                  selected={slot.start === picked}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: slot.start === picked, disabled: waiting }}
                  hitSlop={{ top: 2, bottom: 2 }}
                  onPress={
                    waiting
                      ? undefined
                      : () => {
                          // A new slot has its own "from" time: the customer ticks again for it.
                          if (slot.start !== picked) setEarlyOk(false);
                          setPicked(slot.start);
                          setError(null);
                        }
                  }
                />
              </View>
            ))}
          </View>
        )}

        <Notice>
          {waiting
            ? "A change is already waiting for an answer. You can ask again once it is answered."
            : changing
              ? byRenit(booking)
                ? "Renit's desk has to accept the new time. Until it does, your arrival time stays as it is."
                : "The shop has to accept the new time. Until they do, your arrival time stays as it is."
              : booking.delivery_mode === "pickup"
                ? "This tells the shop when you're coming. You can ask to change it later."
                : byRenit(booking)
                  ? "Renit books the courier partner's rider for this window. You can ask Renit to change it until it's packed."
                  : "This tells the shop when to arrive. You can ask to change it later."}
        </Notice>

        {early ? (
          // 2089:34379 "Early tick": in the body under the notice; the bar keeps the error and the button.
          // A 24 box with the text 12 right of it (x36), both at the row's top. The kit CheckBox's 44 target centres the
          // box 10 down and ends 10 past it: the row starts 10 higher, the text 10 lower, and 2 after the target.
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 2, marginTop: -10 }}>
            <CheckBox
              size={24}
              offLine="brandPanelLine"
              checked={earlyOk}
              onPress={() => setEarlyOk(!earlyOk)}
              accessibilityLabel="OK if it arrives early"
            />
            <View style={{ flex: 1, gap: 2, paddingTop: 10 }}>
              <Text fontSize="text-md" fontWeight="font-semibold" onPress={() => setEarlyOk(!earlyOk)}>
                OK if it arrives early?
              </Text>
              <Text fontSize="text-sm" tone="body">
                {`The rider can come from ${clock(early)}, once the shop packs it. Be ready from then: a rider you miss counts as a missed delivery.`}
              </Text>
            </View>
          </View>
        ) : null}
      </ScrollView>

      <BottomBar>
        {error ? (
          <Text fontSize="text-sm" tone="danger" accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
        <Button onPress={save} loading={saving} disabled={saving || !choice || waiting}>
          {label ? (changing ? `Ask to change to ${label}` : `Confirm ${label}`) : "Pick a time"}
        </Button>
      </BottomBar>
    </NonScrollableContainer>
  );
}
