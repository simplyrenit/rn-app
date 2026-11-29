import { bookingQueryKey, endEarly, fetchEndEarly } from "@/backend/bookings";
import { usePay } from "@/components/booking/use-pay";
import { Skeleton, Text } from "@/components/core";
import CustomBottomSheetModal from "@/components/core/custom-bottom-sheet-modal";
// By path: tests mock the barrel, and these kit pieces are not in their mocks.
import { SheetFooter } from "@/components/core/sheet-footer";
import { SheetHeader } from "@/components/core/sheet-header";
import { DayPickerModal } from "@/components/shop/day-picker-modal";
import { apiError } from "@/lib/api-error";
import { EndEarlyLine, EndEarlyQuote, endEarlyCopy, endEarlyErrorText, payPeriodErrorText } from "@/lib/billing";
import { BookingCustomer, dayShort } from "@/lib/booking";
import { SCREEN_GUTTER, radius } from "@/lib/design-tokens";
import { useTheme } from "@/lib/theme";
import { toast } from "@/lib/toast";
import { BottomSheetModal } from "@gorhom/bottom-sheet";
import React, { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { LayoutChangeEvent, TouchableOpacity, View } from "react-native";
import { ChevronRightIcon } from "react-native-heroicons/outline";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQueryClient } from "react-query";

export interface EndEarlySheetHandle {
  /**
   * `failed` (dev builds only, design fixture 07 2089:29262): open on the failed quote with the network text, without
   * asking the server. A release build ignores it and always asks.
   */
  present: (options?: { failed?: boolean }) => void;
}

// 07 2089:22073 / 29135 / 29262, the sheet's fixed parts: gorhom's 21 grabber row, the 44 title row and its 8, and
// the Sheet footer (hairline, 16, Primary 52, 8, the 20 link, 16) before the home-indicator inset.
const GRABBER = 21;
const HEADER = 52;
const FOOTER = 113;
// Before the body is measured: its loading look (8 + the 150 skeleton + 24).
const LOADING_BODY = 182;

/**
 * A kit Price row (Default / Total), local because `MoneyLine` has no dim value tone for "Not refunded" and
 * booking/parts.tsx is frozen for ENG-434 (pass 2 may swap it in). Default: label 14/20 at 70%, value SemiBold 14/20;
 * Total: both Bold 16/24 under a hairline and 12.
 */
function Line({ line, total = false }: { line: EndEarlyLine; total?: boolean }) {
  const { color } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${line.label}: ${line.value}`}
      style={[
        { flexDirection: "row", alignItems: "center", gap: 12 },
        total ? { borderTopWidth: 1, borderTopColor: color.line, paddingTop: 12 } : null,
      ]}
    >
      <Text fontSize={total ? "text-md" : "text-sm"} fontWeight={total ? "font-bold" : "font-normal"} tone={total ? "default" : "body"} style={{ flex: 1 }}>
        {line.label}
      </Text>
      <Text
        fontSize={total ? "text-md" : "text-sm"}
        fontWeight={total ? "font-bold" : "font-semibold"}
        tone={line.quiet ? "dim" : "default"}
        style={{ textAlign: "right" }}
      >
        {line.value}
      </Text>
    </View>
  );
}

/**
 * Ending a monthly-billed rental early (ENG-282, Figma 9481:5305), built as the cancel sheet is: it first asks the server
 * what ending on a day costs and shows exactly that. The return day can be moved from today to the end of the current
 * month (a later day costs more, an earlier one saves nothing), and each pick asks again. Inside the minimum the notice is
 * paid at once: the end is confirmed, then its pay page opens; unpaid by the return day, it comes out of the deposit.
 */
export const EndEarlySheet = forwardRef<EndEarlySheetHandle, { booking: BookingCustomer }>(({ booking }, ref) => {
  const { number } = booking;
  const { color, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const sheet = useRef<BottomSheetModal>(null);
  const [quote, setQuote] = useState<EndEarlyQuote | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [ending, setEnding] = useState(false);
  const [picking, setPicking] = useState(false);
  const busy = useRef(false);
  // The day last asked about: an answer for an earlier pick that lands late is dropped, never shown or confirmed.
  const asked = useRef<string | null>(null);

  const { phase, pay } = usePay(number, {
    onResult: () => void queryClient.invalidateQueries(bookingQueryKey(number)),
    onError: (error) => toast.error("We couldn't start the payment", { message: payPeriodErrorText(apiError(error)) }),
  });

  // Each ask clears the quote on screen, so no button stands for a day that is no longer the one asked about.
  const load = async (day?: string) => {
    const key = day ?? "";
    asked.current = key;
    setNote(null);
    setFailed(false);
    setQuote(null);
    try {
      const answer = await fetchEndEarly(number, day);
      if (asked.current === key) setQuote(answer);
    } catch (error) {
      if (asked.current !== key) return;
      setFailed(true);
      setNote(endEarlyErrorText(apiError(error)));
    }
  };

  useImperativeHandle(
    ref,
    () => ({
      present: (options) => {
        sheet.current?.present();
        if (__DEV__ && options?.failed) {
          // The network failure a fixture cannot serve: what `load` shows for it, with no request.
          asked.current = "";
          setQuote(null);
          setFailed(true);
          setNote(endEarlyErrorText(null));
          return;
        }
        void load();
      },
    }),
    // `load` reads only the booking number.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [number]
  );

  const confirm = async () => {
    if (!quote || busy.current) return;
    busy.current = true;
    setEnding(true);
    setNote(null);
    try {
      const answer = await endEarly(number, quote.day);
      queryClient.setQueryData(bookingQueryKey(number), answer.booking);
      sheet.current?.dismiss();
      toast.success(`Your rental ends on ${dayShort(quote.day)}`);
      // The end stands whatever happens to the payment: an unpaid notice is due on the return day, on the schedule.
      if (answer.payment) void pay(async () => answer.payment);
    } catch (error) {
      const failure = apiError(error);
      setNote(endEarlyErrorText(failure));
      // The day is no longer one that can be picked (midnight passed): ask again for the server's own.
      if (failure?.code === "day_out_of_range") void load();
      // Whatever refused it, the booking behind the sheet is out of date.
      else if (failure && failure.status > 0) void queryClient.invalidateQueries(bookingQueryKey(number));
    } finally {
      busy.current = false;
      setEnding(false);
    }
  };

  const copy = quote ? endEarlyCopy(quote, booking) : null;
  const working = ending || phase === "working";

  // gorhom needs a height: the body is measured where it is drawn, and the sheet follows it (a quote, a failure, a
  // new day's quote each change it). Until the first measure, the loading body.
  const [body, setBody] = useState<number | null>(null);
  const onBody = (event: LayoutChangeEvent) => setBody(event.nativeEvent.layout.height);
  const height = GRABBER + HEADER + (body ?? LOADING_BODY) + FOOTER + insets.bottom;

  const errorLine = note ? (
    <Text fontSize="text-sm" fontWeight="font-medium" lineHeight={20} accessibilityRole="alert" style={{ color: color.dangerStrong }}>
      {note}
    </Text>
  ) : null;

  return (
    <CustomBottomSheetModal ref={sheet} isDark={isDark} snapPoints={[height]} frame>
      {/* gorhom draws the grabber above this. */}
      <SheetHeader title="End the rental early?" grabber={false} />
      <View onLayout={onBody} style={{ paddingHorizontal: SCREEN_GUTTER, paddingTop: 8, paddingBottom: 24, gap: 12 }}>
        {copy && quote ? (
          <>
            <Text fontSize="text-sm" tone="body">
              {copy.lead}
            </Text>

            <View style={{ gap: 12, padding: 16, borderRadius: radius.button, borderWidth: 1, borderColor: color.line }}>
              {copy.lines.map((line) => (
                <Line key={line.label} line={line} />
              ))}
              <Line line={copy.total} total />
            </View>

            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={`Return day, ${dayShort(quote.day)}. Change it`}
              activeOpacity={0.7}
              disabled={working}
              onPress={() => setPicking(true)}
              style={{
                minHeight: 52,
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                paddingHorizontal: 16,
                borderRadius: radius.button,
                borderWidth: 1,
                borderColor: color.line,
              }}
            >
              <Text fontSize="text-sm" tone="body" style={{ flex: 1 }}>
                Return day
              </Text>
              <Text fontSize="text-sm" fontWeight="font-semibold">
                {dayShort(quote.day)}
              </Text>
              <ChevronRightIcon size={20} color={color.textDim} />
            </TouchableOpacity>

            <Text fontSize="text-sm" tone="body">
              {copy.note}
            </Text>
            {errorLine}
          </>
        ) : failed ? (
          errorLine
        ) : (
          <View accessible accessibilityRole="progressbar" accessibilityLabel="Working out what ending early costs">
            <Skeleton width="100%" height={150} />
          </View>
        )}
      </View>

      <SheetFooter
        primary={
          copy
            ? { label: copy.button, loading: working, disabled: working, onPress: () => void confirm() }
            : failed
              ? // The server's own day: a day it refused is not asked about again. 29262 draws it as the kit Secondary;
                // SheetFooter has no outline primary yet (ENG-433's file, pass 2), so it is the Primary for now.
                { label: "Try again", onPress: () => void load() }
              : // Still asking: nothing to confirm yet.
                { label: "End the rental", loading: true, disabled: true, onPress: () => undefined }
        }
        secondary={{ label: "Keep renting", disabled: ending, onPress: () => sheet.current?.dismiss() }}
      />

      {picking && quote ? (
        <DayPickerModal
          value={quote.day}
          minDate={quote.earliest}
          maxDate={quote.latest}
          title="Return day"
          line={(picked) => (picked ? `The rental ends on ${dayShort(picked)}.` : "Pick the day the rental ends.")}
          onCancel={() => setPicking(false)}
          onPick={(day) => {
            setPicking(false);
            if (day !== quote.day) void load(day);
          }}
        />
      ) : null}
    </CustomBottomSheetModal>
  );
});
