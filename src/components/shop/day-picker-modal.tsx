import { Button, Text } from "@/components/core";
import { SCREEN_GUTTER, fontFamily } from "@/lib/design-tokens";
import { dayLabel } from "@/lib/shop";
import { useTheme } from "@/lib/theme";
import React, { useState } from "react";
import { Modal, StyleSheet, TouchableOpacity, View } from "react-native";
import { Calendar } from "react-native-calendars";
import CalendarHeader from "react-native-calendars/src/calendar/header";
import { ChevronLeftIcon, ChevronRightIcon } from "react-native-heroicons/mini";

interface Props {
  /** The day now set, `YYYY-MM-DD`, or null. */
  value: string | null;
  /** The earliest day that can be picked, `YYYY-MM-DD`. */
  minDate: string;
  /** The last day that can be picked, when there is one (ending a rental early: the end of the current month). */
  maxDate?: string;
  onPick: (day: string) => void;
  /** Present when a day is set: clears it. */
  onClear?: () => void;
  onCancel: () => void;
  /** The heading. "Closed until" is what this was made for. */
  title?: string;
  /** The line under it, from the day now picked. */
  line?: (picked: string | null) => string;
  /**
   * ENG-440: `settings` is the rental-settings card (12 2096:26658 "Day picker card"): r12, one column padded 24/16/16
   * with 4 between heading, line, month, grid and footer; a 44 month row; 28 weekday and 44×40 day cells 2 apart; day
   * numbers Regular; the footer with no hairline and its secondary as a text button. The default is 08's 2094:22168.
   */
  variant?: "default" | "settings";
}

// 2094:22168 names the weekdays with one letter. The library takes its names from the app-wide locale, which the other
// calendars share, so this header draws its own row under the library's month row.
const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

function MonthHeader(props: React.ComponentProps<typeof CalendarHeader>) {
  return <Header {...props} cell={CELL} row={styles.weekdays} />;
}

function SettingsMonthHeader(props: React.ComponentProps<typeof CalendarHeader>) {
  return <Header {...props} cell={SETTINGS.cell} row={styles.settingsWeekdays} />;
}

function Header({
  cell,
  row,
  ...props
}: React.ComponentProps<typeof CalendarHeader> & { cell: number; row: object }) {
  const { color } = useTheme();
  return (
    <View>
      <CalendarHeader {...props} hideDayNames />
      <View style={row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {WEEKDAYS.map((day, index) => (
          <Text
            key={index}
            allowFontScaling={false}
            style={{ width: cell, textAlign: "center", fontSize: 12, lineHeight: 16, fontFamily: fontFamily.medium, color: color.textDim }}
          >
            {day}
          </Text>
        ))}
      </View>
    </View>
  );
}

const closedUntilLine = (picked: string | null) =>
  picked ? `You open again on ${dayLabel(picked)}.` : "Pick the day you open again.";

// The frame's day cell (2094:22168): 40 round, seven to a 308 row with the space between them.
const CELL = 40;
// 2096:26658: seven 44×40 cells fill the 308 row, the picked day a 44×40 pill (r20); weeks 2 apart; a 44 month row
// padded 12 above and 8 below, its chevrons on the row's edges.
const SETTINGS = { cell: 44, height: 40, weekGap: 2, monthRow: 44 } as const;

/**
 * One day, for "Closed until". The range picker next door picks two; this is the
 * same modal surface with a single selected day, because Closed until is a day
 * the shop opens on, not a stretch.
 *
 * Drawn to 2094:22168 (`Modal · Extend until`): a 342 card, r16, a hairline; the heading padded 20/24/8 with its
 * line 2 under it; the month padded 8/16/12 (a 36 month row, 40 weekday and day rows, 4 apart); a hairline, then the
 * footer padded 16/24 with two 52 buttons 8 apart. The month's today marker is the library's, from the phone's clock.
 */
export function DayPickerModal({
  value,
  minDate,
  maxDate,
  onPick,
  onClear,
  onCancel,
  title = "Closed until",
  line = closedUntilLine,
  variant = "default",
}: Props) {
  const { color } = useTheme();
  const [picked, setPicked] = useState<string | null>(value);
  const settings = variant === "settings";
  const cell = settings ? SETTINGS.cell : CELL;
  const cellHeight = settings ? SETTINGS.height : CELL;

  // react-native-calendars takes its inner styles by stylesheet key; these keys are not in its `Theme` type.
  const stylesheets = {
    "stylesheet.calendar.main": {
      container: { paddingLeft: 0, paddingRight: 0, backgroundColor: color.surface },
      week: { marginTop: settings ? SETTINGS.weekGap : 4, marginBottom: 0, flexDirection: "row", justifyContent: "space-between" },
      dayContainer: { width: cell, alignItems: "center" },
      emptyDayContainer: { width: cell },
    },
    "stylesheet.calendar.header": {
      header: {
        height: settings ? SETTINGS.monthRow : 36,
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        paddingTop: settings ? 12 : 4,
        paddingBottom: 8,
        paddingHorizontal: settings ? 0 : 4,
        marginTop: 0,
      },
      monthText: { margin: 0, fontSize: 16, lineHeight: 24, fontFamily: fontFamily.semibold, color: color.text },
      // A 20 chevron in a 44 target that takes no room of its own.
      arrow: { padding: 12, margin: -12 },
      week: { marginTop: 4, height: CELL, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
      dayHeader: {
        width: CELL,
        marginTop: 0,
        marginBottom: 0,
        textAlign: "center",
        fontSize: 12,
        lineHeight: 16,
        fontFamily: fontFamily.medium,
        color: color.textDim,
      },
    },
    // The library draws an invisible 4+1 marking dot under every day; it lifts the number 2.5 off the cell's centre.
    // This picker marks nothing, so the dot takes no room.
    "stylesheet.dot": { dot: { width: 0, height: 0, marginTop: 0, marginHorizontal: 0 } },
    "stylesheet.day.basic": {
      base: { width: cell, height: cellHeight, alignItems: "center", justifyContent: "center" },
      text: {
        marginTop: 0,
        fontSize: 14,
        lineHeight: 20,
        fontFamily: settings ? fontFamily.regular : fontFamily.medium,
        color: color.text,
      },
      selected: { backgroundColor: color.brand, borderRadius: cellHeight / 2 },
      selectedText: { color: color.onBrand, fontFamily: fontFamily.semibold },
      // A day before the first that can be picked: Regular at 60%, at 60% again.
      disabledText: { color: color.textDim, fontFamily: fontFamily.regular, opacity: 0.6 },
    },
  } as object;

  return (
    <Modal
        // Android: draw under the status bar too, so the scrim covers it and
        // insets.top means the same thing as on iOS.
        statusBarTranslucent visible transparent animationType="fade" onRequestClose={onCancel}>
      <TouchableOpacity
        style={[styles.backdrop, { backgroundColor: color.scrim }]}
        activeOpacity={1}
        accessibilityLabel="Dismiss date picker"
        onPress={onCancel}
      >
        <TouchableOpacity
          activeOpacity={1}
          style={[styles.card, settings && styles.settingsCard, { backgroundColor: color.surface, borderColor: color.line }]}
          onPress={() => {}}
        >
          <View style={settings ? styles.settingsHeading : styles.heading}>
            <Text role="sectionTitle" accessibilityRole="header">
              {title}
            </Text>
            <Text fontSize="text-sm" lineHeight={20} tone="body">
              {line(picked)}
            </Text>
          </View>
          <View style={settings ? undefined : styles.month}>
            <Calendar
              current={picked ?? minDate}
              minDate={minDate}
              maxDate={maxDate}
              hideExtraDays
              customHeader={settings ? SettingsMonthHeader : MonthHeader}
              markedDates={picked ? { [picked]: { selected: true } } : {}}
              onDayPress={(day: { dateString: string }) => setPicked(day.dateString)}
              renderArrow={(direction: "left" | "right") =>
                direction === "left" ? (
                  <ChevronLeftIcon size={20} color={color.brandText} />
                ) : (
                  <ChevronRightIcon size={20} color={color.brandText} />
                )
              }
              theme={{
                backgroundColor: color.surface,
                calendarBackground: color.surface,
                textSectionTitleColor: color.textDim,
                monthTextColor: color.text,
                arrowColor: color.brandText,
                dayTextColor: color.text,
                textDisabledColor: color.textDim,
                todayTextColor: color.brandText,
                selectedDayBackgroundColor: color.brand,
                selectedDayTextColor: color.onBrand,
                ...stylesheets,
              }}
            />
          </View>
          <TouchableOpacity
            activeOpacity={1}
            style={settings ? styles.settingsFooter : [styles.footer, { borderTopColor: color.line }]}
          >
            {/* 2094:22168 draws Cancel as the neutral Secondary (#E6E6E6 stroke, black label). No frame draws Clear date.
                2096:26658 draws the secondary as a 52 text button, SemiBold 14/21 brand; Clear date (a day is set) is
                behaviour and takes that look there. */}
            {settings ? (
              <Button variant="ghost" style={[styles.button, styles.settingsSecondary]} onPress={onClear ?? onCancel}>
                <Text fontSize="text-sm" lineHeight={21} fontWeight="font-semibold" tone="brand">
                  {onClear ? "Clear date" : "Cancel"}
                </Text>
              </Button>
            ) : onClear ? (
              <Button variant="outline" style={styles.button} onPress={onClear}>
                Clear date
              </Button>
            ) : (
              <Button variant="outline" tone="neutral" style={styles.button} onPress={onCancel}>
                Cancel
              </Button>
            )}
            <Button disabled={!picked} style={styles.button} onPress={() => picked && onPick(picked)}>
              Confirm
            </Button>
          </TouchableOpacity>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // The frame's Weekdays row: 40 high, 4 under the month row, seven 40 cells with the space between them.
  weekdays: { marginTop: 4, height: CELL, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  backdrop: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: SCREEN_GUTTER,
  },
  card: {
    width: "100%",
    borderRadius: 16,
    borderWidth: 1,
    overflow: "hidden",
  },
  heading: { paddingTop: 20, paddingHorizontal: 24, paddingBottom: 8, gap: 2 },
  month: { paddingTop: 8, paddingHorizontal: 16, paddingBottom: 12 },
  footer: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 24,
    paddingVertical: 16,
    borderTopWidth: 1,
  },
  button: { flex: 1 },
  // 2096:26658: the border is inside the 24/16/16 padding, as Figma counts it.
  settingsCard: { borderRadius: 12, paddingTop: 24, paddingHorizontal: 16, paddingBottom: 16, gap: 4 },
  settingsHeading: { gap: 4 },
  settingsWeekdays: { marginTop: 4, height: 28, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  settingsFooter: { flexDirection: "row", gap: 8, paddingTop: 12 },
  // The ghost Button drops the 20 side padding, and Yoga counts padding in a `flex: 1` basis, so without it the halves
  // split 130/170 instead of the frame's 150/150 (measured on iOS).
  settingsSecondary: { minHeight: 52, paddingHorizontal: 20 },
});
