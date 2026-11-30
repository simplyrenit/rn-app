import { BottomBar, Text } from "@/components/core";
import { SCREEN_GUTTER, fontFamily, ink } from "@/lib/design-tokens";
import { pluralize } from "@/lib/pluralize";
import { useTheme } from "@/lib/theme";
import moment from "moment";
import React, { useMemo, useState } from "react";
import { ScrollView, TouchableOpacity, View } from "react-native";
import { Calendar } from "react-native-calendars";
import type { MarkedDates } from "react-native-calendars/src/types";
import { ChevronLeftIcon, ChevronRightIcon, XMarkIcon } from "react-native-heroicons/outline";

export interface DateRange {
  startDate: string;
  endDate: string;
}

// Figma 2095:23328 / 2095:23467 `Calendar · November 2026`: a flush 342 calendar, a 44 month row, a 20 weekday row,
// then 40-high day cells a seventh of the width each, every row 4 apart. A range is one pill: its ends are the solid
// danger fill rounded (20) on their outer side only, the days between are the wash.
const MONTH_ROW = 44;
const WEEKDAY_ROW = 20;
const ROW_GAP = 4;
const DAY_HEIGHT = 40;
const CAP = 20;
const CHEVRON = 20;
/** A day cell is 40 high in a 44 row pitch; the slop makes up Apple's 44pt floor. */
const DAY_HIT_SLOP = { top: 2, bottom: 2, left: 0, right: 0 };

const ISO = "YYYY-MM-DD";

/**
 * The label on the solid danger fill.
 *
 * `dangerStrong` is a deep red on light (#D92D20) and a salmon on dark (#F97066). White clears AA on the first and
 * fails it on the second, so dark takes the canvas instead. This wants an `onDanger` token; until then it is derived
 * here.
 */
const onDangerFill = (isDark: boolean) =>
  isDark ? ink.canvas(true) : ink.onBrand();

/**
 * Marks one contiguous block per range: where it starts and where it ends. The colours are the day cell's.
 *
 * This loop existed five times across the two screens — once to hydrate from the API, twice on confirm, twice on
 * remove — and the copies had drifted. The remove copies dropped the `|| startDate` fallback the confirm copies
 * carry, so a single-day range removed its neighbour's marks and left its own; and the confirm copies re-marked the
 * *pre-merge* ranges, so merging two overlapping spans left solid endpoint caps stranded in the middle of the merged
 * block.
 */
const markRanges = (ranges: DateRange[]): MarkedDates => {
  const marked: MarkedDates = {};

  ranges.forEach((range) => {
    const start = range.startDate;
    const end = range.endDate || range.startDate;
    let cursor = moment(start);

    while (cursor.isSameOrBefore(end)) {
      marked[cursor.format(ISO)] = {
        startingDay: cursor.isSame(start),
        endingDay: cursor.isSame(end),
      };
      cursor = cursor.add(1, "day");
    }
  });

  return marked;
};

/** Total days covered, endpoints inclusive. */
const totalDays = (ranges: DateRange[]) =>
  ranges.reduce(
    (acc, range) =>
      acc +
      moment(range.endDate || range.startDate).diff(
        moment(range.startDate),
        "days"
      ) +
      1,
    0
  );

interface Props {
  /** Ranges already saved against the product. */
  initialRanges?: DateRange[];
  /** Label of the primary action — the editor's "Update". */
  submitLabel: string;
  onSubmit: (ranges: DateRange[]) => void;
  /**
   * The submit is a network call that has not come back. Shows a spinner on the
   * button and blocks a second press.
   */
  submitting?: boolean;
  /**
   * Dev only (design fixtures, the screen passes it from `design`): the calendar's "today" as `YYYY-MM-DD`. It sets
   * the earliest pickable day, the month shown and the day drawn as today, so a frame drawn on another date matches.
   */
  today?: string;
  /** Dev only (design fixtures): a picked range that has not been added yet. */
  initialSelection?: DateRange;
}

/**
 * The multi-range unavailability calendar behind EditProductAvailability.
 *
 * It was shared with the old listing flow's step 6, which carried 191 lines of divergence from this copy: the flow
 * could not hydrate ranges it had been given, and both split the screen with percentage heights in one copy and flex
 * in the other.
 */
export function UnavailabilityEditor({
  initialRanges,
  submitLabel,
  onSubmit,
  submitting = false,
  today,
  initialSelection,
}: Props) {
  const { color, isDark } = useTheme();
  const [ranges, setRanges] = useState<DateRange[]>(() => initialRanges ?? []);
  const [selectedRange, setSelectedRange] = useState<DateRange | null>(initialSelection ?? null);

  const minDate = today ?? moment().format(ISO);

  // Derived, not a third piece of state. Every "recalculate marked dates" block
  // in the two screens was an attempt to keep a cache in step with the ranges
  // it was derived from, and each block got it slightly differently wrong.
  const markedDates = useMemo<MarkedDates>(
    () => ({
      ...markRanges(ranges),
      ...(selectedRange ? markRanges([selectedRange]) : null),
    }),
    [ranges, selectedRange]
  );

  const handleDayPress = (day: { dateString: string }) => {
    if (moment(day.dateString).isBefore(minDate, "day")) return;

    setSelectedRange((previous) => {
      // A tap before the current start is a new start, not an invalid end —
      // which is what picking an earlier date obviously means, and is the rule
      // the shared `DateRangePicker` already follows. Both screens took it as
      // an end date, which marked nothing at all (the paint loop runs from the
      // start forwards) and committed a range whose length was negative.
      if (!previous || moment(day.dateString).isBefore(previous.startDate, "day")) {
        return { startDate: day.dateString, endDate: "" };
      }
      return { ...previous, endDate: day.dateString };
    });
  };

  /** Commits the pending selection, absorbing any ranges it overlaps. */
  const confirmDateRange = () => {
    if (!selectedRange) return;

    const rangeToAdd: DateRange = {
      startDate: selectedRange.startDate,
      endDate: selectedRange.endDate || selectedRange.startDate,
    };

    let mergedStart = moment(rangeToAdd.startDate);
    let mergedEnd = moment(rangeToAdd.endDate);
    const untouched: DateRange[] = [];

    ranges.forEach((range) => {
      const rangeStart = moment(range.startDate);
      const rangeEnd = moment(range.endDate || range.startDate);
      const overlaps =
        moment(rangeToAdd.startDate).isBetween(rangeStart, rangeEnd, "day", "[]") ||
        moment(rangeToAdd.endDate).isBetween(rangeStart, rangeEnd, "day", "[]") ||
        rangeStart.isBetween(rangeToAdd.startDate, rangeToAdd.endDate, "day", "[]") ||
        rangeEnd.isBetween(rangeToAdd.startDate, rangeToAdd.endDate, "day", "[]");

      if (overlaps) {
        mergedStart = moment.min(mergedStart, rangeStart);
        mergedEnd = moment.max(mergedEnd, rangeEnd);
      } else {
        untouched.push(range);
      }
    });

    const merged: DateRange = {
      startDate: mergedStart.format(ISO),
      endDate: mergedEnd.format(ISO),
    };

    // Chronological. Appending put a merged range at the bottom of a list the
    // customer is reading, so absorbing an early range made it jump to the end.
    setRanges(
      [...untouched, merged].sort((a, b) => a.startDate.localeCompare(b.startDate))
    );
    setSelectedRange(null);
  };

  const removeRange = (index: number) => {
    setRanges((previous) => previous.filter((_, i) => i !== index));
  };

  return (
    <View style={{ flex: 1 }}>
      <View
        style={{
          flex: 1,
          paddingHorizontal: SCREEN_GUTTER,
          paddingTop: 8,
          gap: 24,
        }}
      >
        <Calendar
          minDate={minDate}
          current={today}
          markingType="custom"
          markedDates={markedDates}
          onDayPress={handleDayPress}
          enableSwipeMonths
          // The frame leaves the cells outside the month empty.
          hideExtraDays
          // The library's own header, restyled: a custom one drops the header ref that `enableSwipeMonths` and the
          // VoiceOver month actions go through.
          renderArrow={(direction) =>
            direction === "left" ? (
              <ChevronLeftIcon color={color.text} size={CHEVRON} />
            ) : (
              <ChevronRightIcon color={color.text} size={CHEVRON} />
            )
          }
          theme={
            {
              calendarBackground: color.canvas,
              // A 44 month row, then the 20 weekday row 4 under it (12/16 at its top). An override replaces the
              // library's whole style for that key, so each one carries its own type and colour.
              "stylesheet.calendar.header": {
                header: {
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                  height: MONTH_ROW,
                  paddingLeft: 0,
                  paddingRight: 0,
                  marginTop: 0,
                },
                monthText: {
                  margin: 0,
                  fontFamily: fontFamily.semibold,
                  fontSize: 16,
                  lineHeight: 24,
                  color: color.text,
                },
                arrow: { padding: 0 },
                week: {
                  marginTop: ROW_GAP,
                  height: WEEKDAY_ROW,
                  flexDirection: "row",
                  justifyContent: "space-around",
                },
                dayHeader: {
                  width: 32,
                  textAlign: "center",
                  fontFamily: fontFamily.medium,
                  fontSize: 12,
                  lineHeight: 16,
                  color: color.textDim,
                },
              },
              // The library pads its month 5pt a side and its weeks 7pt apart;
              // the frame's calendar is flush and 4 apart.
              "stylesheet.calendar.main": {
                container: { paddingLeft: 0, paddingRight: 0 },
                week: {
                  marginTop: ROW_GAP,
                  marginBottom: 0,
                  flexDirection: "row",
                  justifyContent: "space-around",
                },
              },
            } as any
          }
          dayComponent={({ date, state }) => {
            if (!date) return null;
            const marked = markedDates[date.dateString];
            const isDisabled = state === "disabled";
            const isEnd = Boolean(marked?.startingDay || marked?.endingDay);
            // A design fixture's clock replaces the device's: the device's own today is then just another day.
            const isToday = today ? date.dateString === today : state === "today";

            const label = marked
              ? isEnd
                ? onDangerFill(isDark)
                : color.dangerStrong
              : isDisabled
              ? color.textDim
              : isToday
              ? color.brandText
              : color.text;

            return (
              <TouchableOpacity
                disabled={isDisabled}
                onPress={() => handleDayPress(date)}
                accessibilityRole="button"
                accessibilityLabel={date.dateString}
                accessibilityState={{
                  disabled: isDisabled,
                  selected: Boolean(marked),
                }}
                hitSlop={DAY_HIT_SLOP}
                style={{
                  // Stretched to the full column so adjacent days touch: a
                  // range is one pill, capped only where it starts and ends.
                  alignSelf: "stretch",
                  height: DAY_HEIGHT,
                  justifyContent: "center",
                  alignItems: "center",
                  backgroundColor: marked
                    ? isEnd
                      ? color.dangerStrong
                      : color.dangerWash
                    : "transparent",
                  borderTopLeftRadius: marked?.startingDay ? CAP : 0,
                  borderBottomLeftRadius: marked?.startingDay ? CAP : 0,
                  borderTopRightRadius: marked?.endingDay ? CAP : 0,
                  borderBottomRightRadius: marked?.endingDay ? CAP : 0,
                }}
              >
                <Text
                  fontSize="text-sm"
                  fontWeight={
                    marked ? "font-semibold" : isToday && !isDisabled ? "font-bold" : "font-medium"
                  }
                  style={{ color: label }}
                >
                  {date.day}
                </Text>
              </TouchableOpacity>
            );
          }}
        />

        <View style={{ flex: 1, gap: 4 }}>
          {ranges.length > 0 ? (
            <Text fontWeight="font-bold" fontSize="text-md">
              The product will be unavailable for{" "}
              {pluralize(totalDays(ranges), "day")}
            </Text>
          ) : (
            <Text fontSize="text-md" fontWeight="font-bold" tone="body">
              Choose the dates where the product will be unavailable
            </Text>
          )}

          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 4 }}>
            {ranges.map((range, index) => {
              const label = `${moment(range.startDate).format("MMM D, YYYY")}${
                range.endDate
                  ? ` - ${moment(range.endDate).format("MMM D, YYYY")}`
                  : ""
              }`;

              return (
                <View
                  key={`${range.startDate}-${range.endDate}`}
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                    paddingVertical: 8,
                  }}
                >
                  <Text fontSize="text-md">{`• ${label}`}</Text>

                  <TouchableOpacity
                    accessibilityRole="button"
                    // Was labelled "Close" in both copies, which is what the
                    // control that leaves the screen does.
                    accessibilityLabel={`Remove ${label}`}
                    onPress={() => removeRange(index)}
                    hitSlop={10}
                  >
                    <XMarkIcon size={24} color={color.text} />
                  </TouchableOpacity>
                </View>
              );
            })}
          </ScrollView>
        </View>
      </View>

      <BottomBar
        layout="secondary-primary"
        secondary={{
          label: "Add date log",
          onPress: confirmDateRange,
          disabled: !selectedRange,
        }}
        primary={{
          label: submitLabel,
          onPress: () => onSubmit(ranges),
          loading: submitting,
        }}
      />
    </View>
  );
}
