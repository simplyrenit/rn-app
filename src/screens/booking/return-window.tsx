import { askEarlyReturn, bookingQueryKey, fetchReturnWindows, setReturnWindow, useBooking } from "@/backend/bookings";
import { BookingLoadError, BookingLoading, Notice } from "@/components/booking/parts";
import { BottomBar, Button, Chip, SubpageHeader, Text } from "@/components/core";
import { NonScrollableContainer } from "@/components/core/non-scrollable-container";
import { apiError } from "@/lib/api-error";
import { TimeWindow, dayShort, todayIst, windowLabel } from "@/lib/booking";
import { correctedNow } from "@/lib/server-clock";
import { earlyPickNote, earlyRequestCopy, nowWhen, returnWindowCopy, returnWindowErrorText } from "@/lib/day-of";
import { SCREEN_GUTTER, radius } from "@/lib/design-tokens";
import { useTheme } from "@/lib/theme";
import { toast } from "@/lib/toast";
import { RouteProps, useTypedNavigation } from "@/lib/types";
import { useRoute } from "@react-navigation/native";
import React, { useRef, useState } from "react";
import { ScrollView, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { useQuery, useQueryClient } from "react-query";

/** ENG-442's Return now, in the place of a slot's start. */
const NOW = "now";
// 07 2089:22208 / 2171:30925: slots are 48-high chips two to a row, 12 apart side by side and 8 apart down; days 44.
const SLOT_HEIGHT = 48;
const SLOT_GAP = 12;
const DAY_HEIGHT = 44;

/** Dev only (a design fixture's `design`, 22208 and 2171:30925): the first pick and the day shown. */
type Seed = { picked?: string; day?: string };

/**
 * C6 (B1): the slot Renit's courier partner collects the return in, from the server's courier slots (`return-window/`).
 * BK-07's picker, with no shop to answer: a pick is one tap, and picking again moves it while the server still offers it.
 * A slot that has just filled, or closed, is refused and the list is read again.
 * ENG-442: before the last day it also offers Return now and the earlier days. Those are asked of the shop, which accepts
 * or declines; nothing is booked until it accepts.
 */
export default function ReturnWindowScreen() {
  const { params } = useRoute<RouteProps<"BookingReturnWindow">>();
  const navigation = useTypedNavigation();
  const { color } = useTheme();
  const { width: screen } = useWindowDimensions();
  const queryClient = useQueryClient();
  // Release builds constant-fold `__DEV__`, so the seed is never read there.
  const design = __DEV__ ? (params as { design?: Seed }).design : undefined;
  const bookingQuery = useBooking(params.number);
  const booking = bookingQuery.data;
  const slotsQuery = useQuery(["return-windows", params.number], () => fetchReturnWindows(params.number), { staleTime: 0 });

  const [picked, setPicked] = useState<string | null>(design?.picked ?? null);
  const [shownDay, setShownDay] = useState<string | null>(design?.day ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  const header = <SubpageHeader title="Return" />;

  if (!booking || !slotsQuery.data) {
    const failed = bookingQuery.isError || slotsQuery.isError;
    return (
      <NonScrollableContainer>
        {header}
        {failed ? (
          <BookingLoadError
            error={bookingQuery.error ?? slotsQuery.error}
            what="the return times"
            onRetry={() => {
              void bookingQuery.refetch();
              void slotsQuery.refetch();
            }}
          />
        ) : (
          <BookingLoading label="Loading the return times" />
        )}
      </NonScrollableContainer>
    );
  }

  const data = slotsQuery.data;
  const changing = Boolean(booking.courier?.return?.window);
  const now = correctedNow(booking.server_time, bookingQuery.dataUpdatedAt);
  const today = todayIst(now);
  // ENG-442: the earlier days (the shop accepts first), then the day offered as before.
  const days = [...(data.early_days ?? []), { day: data.day, windows: data.windows }];
  const day = shownDay && days.some((d) => d.day === shownDay) ? shownDay : data.day;
  const windows = days.find((d) => d.day === day)?.windows ?? [];
  const copy = returnWindowCopy({ day, earliest: data.earliest }, booking.last_day, changing, today);
  const returnNow = data.now ?? null;
  const choice = picked === NOW ? returnNow : windows.find((w) => w.start === picked) ?? null;
  // Anything before the day offered is an ask of the shop's, never a pick.
  const early = picked === NOW || (choice !== null && day !== data.day);
  const lastDay = booking.courier?.return?.earliest ?? booking.last_day;
  const waiting = earlyRequestCopy(data.request ?? booking.courier?.return?.request, lastDay, now, booking.courier?.return?.window);
  // The no-fee day is marked, also when the last day had no slot and the server moved it (`earliest`).
  const noFee = (d: string) => d === booking.last_day || d === data.earliest;
  const dayLabel = (d: string) => (d === today ? "Today" : noFee(d) ? `${dayShort(d)} · last day` : dayShort(d));

  const save = async () => {
    if (!choice || busy.current) return;
    busy.current = true;
    setSaving(true);
    setError(null);
    try {
      if (early) {
        const pick = picked === NOW ? ({ now: true } as const) : { start: choice.start };
        queryClient.setQueryData(bookingQueryKey(params.number), await askEarlyReturn(params.number, pick));
        toast.success("Asked the shop", { message: "We'll tell you when they answer. Nothing is booked until then." });
      } else {
        queryClient.setQueryData(bookingQueryKey(params.number), await setReturnWindow(params.number, choice.start));
        toast.success("Return window set", { message: "Renit books the rider and tells you who is coming." });
      }
      void queryClient.invalidateQueries(["return-windows", params.number]);
      navigation.goBack();
    } catch (failure) {
      const problem = apiError(failure);
      setError(returnWindowErrorText(problem));
      // A slot taken or closed meanwhile, or a booking that moved on: read both again.
      if (problem && problem.status > 0) {
        setPicked(null);
        void slotsQuery.refetch();
        void bookingQuery.refetch();
      }
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  const label = picked === NOW ? "Return now" : choice ? windowLabel(choice) : null;
  const action = !label
    ? "Pick a time"
    : picked === NOW
      ? "Ask the shop: return now"
      : early
        ? `Ask the shop for ${label} ${day === today ? "today" : dayShort(day)}`
        : `Confirm ${label}`;
  const pickSlot = (start: string) => {
    setPicked(start);
    setError(null);
  };

  // Two to a row on the gutters, from the window (165 at 390, 150 at 360); `space-between` takes up any rounding.
  const slotWidth = (screen - 2 * SCREEN_GUTTER - SLOT_GAP) / 2;
  const pickedLook = (selected: boolean) => ({
    borderColor: selected ? color.brand : color.line,
    backgroundColor: selected ? color.brandPanel : color.surface,
  });

  return (
    <NonScrollableContainer>
      {header}
      <ScrollView
        showsVerticalScrollIndicator={false}
        // The frames' Body: 8 above, 32 below, 16 between.
        contentContainerStyle={{ paddingHorizontal: SCREEN_GUTTER, paddingTop: 8, paddingBottom: 32, gap: 16 }}
      >
        <View style={{ gap: 4 }}>
          <Text role="screenTitle" accessibilityRole="header">
            {copy.title}
          </Text>
          <Text fontSize="text-sm" tone="dim">
            {copy.sub}
          </Text>
        </View>

        {/* NEW · Notice · Info (brand) · Waiting for the shop (2171:31003): the info glyph, as the tone draws it. */}
        {waiting?.open ? (
          <Notice tone="brand" title={waiting.title}>
            {`${waiting.body} A time you pick below takes its place.`}
          </Notice>
        ) : null}

        {copy.note ? <Notice tone="warning">{copy.note}</Notice> : null}

        {/* NEW · Return now card (2171:30925): a bordered 342×100 card, 16 inside its 1pt edge; picked, it takes the
            chip's picked look. */}
        {returnNow ? (
          <TouchableOpacity
            accessibilityRole="radio"
            accessibilityState={{ selected: picked === NOW }}
            accessibilityLabel={`Return now, a rider ${nowWhen(returnNow, today)}`}
            activeOpacity={0.7}
            onPress={() => pickSlot(NOW)}
            style={{ padding: 16, gap: 2, borderRadius: radius.button, borderWidth: 1, ...pickedLook(picked === NOW) }}
          >
            <Text fontSize="text-md" fontWeight="font-bold">
              Return now
            </Text>
            <Text fontSize="text-sm" tone="dim">
              {`A rider comes ${nowWhen(returnNow, today)}, once the shop accepts`}
            </Text>
          </TouchableOpacity>
        ) : null}

        {/* NEW · Day row (scrolls sideways): 2171:30925 clips it at the gutters. */}
        {days.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {days.map((d) => {
              const selected = d.day === day;
              return (
                <Chip
                  key={d.day}
                  label={dayLabel(d.day)}
                  selected={selected}
                  height={DAY_HEIGHT}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    setShownDay(d.day);
                    if (picked !== NOW) setPicked(null);
                  }}
                />
              );
            })}
          </ScrollView>
        ) : null}

        {windows.length === 0 ? (
          <Notice tone="warning">No return times are left. Call via Renit and the desk will set one with you.</Notice>
        ) : (
          <View
            accessibilityRole="radiogroup"
            style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 8 }}
          >
            {windows.map((slot: TimeWindow) => {
              const selected = slot.start === picked;
              return (
                <Chip
                  key={slot.start}
                  label={windowLabel(slot)}
                  selected={selected}
                  width={slotWidth}
                  height={SLOT_HEIGHT}
                  align="start"
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={windowLabel(slot)}
                  onPress={() => pickSlot(slot.start)}
                />
              );
            })}
          </View>
        )}

        {early || day !== data.day ? <Notice>{earlyPickNote(data.reply_minutes)}</Notice> : null}

        <Notice>
          Record it and close the bag with the spare seal before the rider comes. Late charges stop at your recording, so a
          rider's delay never costs you a day.
        </Notice>
      </ScrollView>

      {/* A refused pick says why above the button, in the bar's content strip. */}
      {error ? (
        <BottomBar>
          <Text fontSize="text-sm" tone="danger" accessibilityRole="alert">
            {error}
          </Text>
          <Button onPress={save} loading={saving} disabled={saving || !choice} style={{ paddingHorizontal: 0 }}>
            {action}
          </Button>
        </BottomBar>
      ) : (
        <BottomBar primary={{ label: action, onPress: save, loading: saving, disabled: saving || !choice }} />
      )}
    </NonScrollableContainer>
  );
}
