import { bookingQueryKey, cancelBooking, fetchCancelOutcome, readUntilRefund } from "@/backend/bookings";
import { Button, Skeleton, Text } from "@/components/core";
// By path: tests mock the barrel, and these kit pieces are not in their mocks.
import { confirmSheetHeight } from "@/components/core/confirm-sheet";
import CustomBottomSheetModal from "@/components/core/custom-bottom-sheet-modal";
import { SheetHeader } from "@/components/core/sheet-header";
import { apiError } from "@/lib/api-error";
import { BookingCustomer, CancelOutcome, cancelCopy, cancelErrorText, cancelledKey } from "@/lib/booking";
import { cancelHead } from "@/lib/booking-lines";
import { SCREEN_GUTTER } from "@/lib/design-tokens";
import { useTheme } from "@/lib/theme";
import { toast } from "@/lib/toast";
import { BottomSheetModal } from "@gorhom/bottom-sheet";
import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { LayoutChangeEvent, NativeSyntheticEvent, TextLayoutEventData, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQueryClient } from "react-query";

export interface CancelSheetHandle {
  present: () => void;
  /**
   * Dev builds only (a design fixture, ENG-430): ask the server what cancelling would do and open the sheet once the
   * answer is in and measured, so the first frame drawn is the settled sheet at its final height.
   */
  presentWhenReady?: () => void;
}

const isOutcome = (value: unknown): value is CancelOutcome =>
  typeof value === "object" && value !== null && typeof (value as CancelOutcome).case === "string";

// Sheet · Confirm destructive (figma/00 2110:30387; 05 2089:32636), as `ConfirmSheet` draws it: the body pads 0/24/8,
// a wrapped title is padded 8 above and below its lines. The height without the body comes from `confirmSheetHeight`.
const BODY_BOTTOM = 8;
const WRAPPED_TITLE_PAD = 8;

/**
 * Cancelling a request or a booking. The sheet first asks the server what
 * cancelling would do to the money and shows exactly that; the cancel call then
 * says which outcome was shown (`case`, decision A-33). If the booking has moved
 * on in between (the owner accepted a second ago, the free time just ended) the
 * server cancels nothing and sends the new outcome, which replaces the one on
 * screen and is asked about again. So a tap never costs more than the sheet said.
 *
 * `courier`: a B1 courier booking, whose courier fee the sheet never says goes to the owner. `booking`: with several items
 * the sheet first says the cancel covers all of them, and whether they stay in the cart (CT-33).
 *
 * Drawn as the kit's Sheet · Confirm destructive (REVIEW b2-13), not with `ConfirmSheet`: the body has its own loading,
 * failed and basket-head states. gorhom needs a snap height before the sheet draws, so the title and the body are laid
 * out in an invisible copy beside the sheet, and the height is made from what was measured for the words on screen.
 */
export const CancelSheet = forwardRef<
  CancelSheetHandle,
  { number: string; courier?: boolean; booking?: BookingCustomer }
>(({ number, courier = false, booking }, ref) => {
  const { color, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const queryClient = useQueryClient();
  const sheet = useRef<BottomSheetModal>(null);
  const [outcome, setOutcome] = useState<CancelOutcome | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const busy = useRef(false);
  const waitingToPresent = useRef(false);

  const load = async () => {
    setOutcome(null);
    setNote(null);
    setFailed(false);
    try {
      setOutcome(await fetchCancelOutcome(number));
    } catch (error) {
      setFailed(true);
      setNote(cancelErrorText(apiError(error)));
    }
  };

  useImperativeHandle(
    ref,
    () => ({
      present: () => {
        sheet.current?.present();
        void load();
      },
      presentWhenReady: __DEV__
        ? () => {
            waitingToPresent.current = true;
            void load();
          }
        : undefined,
    }),
    // `load` reads only the booking number.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [number]
  );

  const confirm = async () => {
    if (!outcome || busy.current) return;
    busy.current = true;
    setCancelling(true);
    setNote(null);
    try {
      const answer = await cancelBooking(number, outcome.case);
      // The page behind says what the server did with the money (the outcome it carried out, else the one shown here).
      // Set before the booking, so the booking's re-render already has it.
      const done = answer.outcome ?? outcome;
      queryClient.setQueryData(cancelledKey(number), done);
      queryClient.setQueryData(bookingQueryKey(number), answer.booking);
      // The refund row comes a few seconds after the cancel: read the booking again until it is there.
      void readUntilRefund(queryClient, number, done);
      sheet.current?.dismiss();
      toast.success(outcome.case === "ringing" ? "Request cancelled" : "Booking cancelled");
    } catch (error) {
      const failure = apiError(error);
      setNote(cancelErrorText(failure));
      const next = failure?.details?.outcome;
      if (failure?.code === "outcome_changed" && isOutcome(next)) setOutcome(next);
      // Whatever refused it, the booking on screen behind the sheet is out of date.
      else if (failure && failure.status > 0) void queryClient.invalidateQueries(bookingQueryKey(number));
    } finally {
      busy.current = false;
      setCancelling(false);
    }
  };

  const copy = outcome ? cancelCopy(outcome, courier) : null;
  const head = outcome && booking ? cancelHead(outcome, booking) : null;
  const title = copy?.title ?? "Cancel?";
  const lines = copy ? [...copy.lines, ...(head?.stay ? [head.stay] : [])] : [];

  // What the body shows; a measurement counts only for the words it was made of.
  const bodyKey = JSON.stringify([lines, head?.title, head?.sub, note, copy ? "copy" : failed ? "failed" : "loading"]);
  const [titleSize, setTitleSize] = useState<{ key: string; lines: number } | null>(null);
  const [bodySize, setBodySize] = useState<{ key: string; height: number } | null>(null);
  const titleLines = titleSize?.key === title ? titleSize.lines : null;
  const bodyHeight = bodySize?.key === bodyKey ? bodySize.height : null;
  const measured = titleLines !== null && bodyHeight !== null;
  const lastHeight = useRef<number | null>(null);
  const height = measured
    ? confirmSheetHeight(titleLines, 0) + (bodyHeight > 0 ? bodyHeight + BODY_BOTTOM : 0)
    : lastHeight.current ?? confirmSheetHeight(1, 3);
  if (measured) lastHeight.current = height;

  // After the measured height has committed, so the sheet opens at it.
  const settled = measured && (copy !== null || failed);
  useEffect(() => {
    if (!settled || !waitingToPresent.current) return;
    waitingToPresent.current = false;
    sheet.current?.present();
  }, [settled]);

  const onTitle = (event: NativeSyntheticEvent<TextLayoutEventData>) =>
    setTitleSize({ key: title, lines: event.nativeEvent.lines.length });
  const onBody = (event: LayoutChangeEvent) => setBodySize({ key: bodyKey, height: event.nativeEvent.layout.height });

  const content = (live: boolean) => (
    <View style={{ gap: 8 }} onLayout={live ? undefined : onBody}>
      {head ? (
        <View style={{ gap: 2, padding: 16, borderRadius: 12, backgroundColor: color.surfaceMuted }}>
          <Text fontSize="text-md" fontWeight="font-semibold">
            {head.title}
          </Text>
          {head.sub ? (
            <Text fontSize="text-sm" tone="body">
              {head.sub}
            </Text>
          ) : null}
        </View>
      ) : null}
      {copy ? (
        lines.map((line) => (
          <Text key={line} fontSize="text-sm" lineHeight={20} tone="body">
            {line}
          </Text>
        ))
      ) : failed ? null : live ? (
        <View accessible accessibilityRole="progressbar" accessibilityLabel="Working out what cancelling does">
          <Skeleton width="100%" height={48} />
        </View>
      ) : (
        // The measuring copy only needs the height: an unseen Skeleton would keep its loop running.
        <View style={{ height: 48 }} />
      )}
      {note ? (
        <Text
          fontSize="text-sm"
          lineHeight={20}
          accessibilityRole={live ? "alert" : undefined}
          style={{ color: color.dangerStrong }}
        >
          {note}
        </Text>
      ) : null}
    </View>
  );

  return (
    <>
      {/* The measuring copy: laid out at the sheet's text width, never seen or read out. */}
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ position: "absolute", left: 0, top: 0, opacity: 0, width: width - 2 * SCREEN_GUTTER }}
      >
        <Text role="sectionTitle" onTextLayout={onTitle}>
          {title}
        </Text>
        {content(false)}
      </View>
      <CustomBottomSheetModal ref={sheet} isDark={isDark} snapPoints={[height + insets.bottom]} frame>
        {/* gorhom draws the grabber above this. */}
        <View style={titleLines !== null && titleLines > 1 ? { paddingVertical: WRAPPED_TITLE_PAD } : undefined}>
          <SheetHeader title={title} grabber={false} />
        </View>
        <View style={{ paddingHorizontal: SCREEN_GUTTER, paddingBottom: BODY_BOTTOM }}>{content(true)}</View>
        <View
          style={{
            paddingHorizontal: SCREEN_GUTTER,
            paddingTop: 16,
            paddingBottom: 4 + insets.bottom,
            alignItems: "center",
            gap: 4,
          }}
        >
          {copy ? (
            // The kit draws this sheet's Destructive 56 high (2110:30387), as ConfirmSheet passes it.
            <Button
              variant="warning"
              loading={cancelling}
              disabled={cancelling}
              onPress={confirm}
              style={{ alignSelf: "stretch", minHeight: 56 }}
            >
              {copy.confirm}
            </Button>
          ) : failed ? (
            <Button variant="outline" onPress={() => void load()} style={{ alignSelf: "stretch" }}>
              Try again
            </Button>
          ) : null}
          <Button variant="ghost" tone="muted" disabled={cancelling} onPress={() => sheet.current?.dismiss()}>
            Keep it
          </Button>
        </View>
      </CustomBottomSheetModal>
    </>
  );
});
