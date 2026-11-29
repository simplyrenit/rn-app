import { bookingQueryKey } from "@/backend/bookings";
import { postReceived } from "@/backend/handover";
import { ItemRow } from "@/components/booking/items";
import { Pill, TextButton } from "@/components/booking/parts";
import { Text } from "@/components/core";
import CustomBottomSheetModal from "@/components/core/custom-bottom-sheet-modal";
// By path, not the barrel: tests mock the barrel.
import { SheetFooter } from "@/components/core/sheet-footer";
import { SheetHeader } from "@/components/core/sheet-header";
import { StatusChip } from "@/components/handover/parts";
import { apiError } from "@/lib/api-error";
import { BookingCustomer, BookingLine } from "@/lib/booking";
import {
  Received,
  Tick,
  Ticks,
  liveLines,
  notHereCopy,
  receivedBody,
  rememberTicks,
  rememberedTicks,
  ticksOf,
} from "@/lib/booking-lines";
import { dayErrorText, telUrl } from "@/lib/day-of";
import { track } from "@/lib/events";
import { SCREEN_GUTTER, radius, space } from "@/lib/design-tokens";
import { useTheme } from "@/lib/theme";
import { toast } from "@/lib/toast";
import { BottomSheetModal } from "@gorhom/bottom-sheet";
import React, { forwardRef, useState } from "react";
import { Linking, TouchableOpacity, View } from "react-native";
import { CheckCircleIcon } from "react-native-heroicons/outline";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQueryClient } from "react-query";

/**
 * The day-of ticks on a booking of several items (cart D44, CT-34): Got it or Not here for each item. The code shows once
 * every item has one; the ticks then go to the server as evidence (logged once). They never hold the code back: a counter
 * with no signal must still be able to hand over, so a send that fails is offered again (`retry`) while the code stays.
 * Undo works until the server has them; this phone keeps the server's answer for the rest of the run.
 *
 * `seed` (dev only, a design fixture's `design.ticks`, 06 2089:35964): the first draft when this phone holds nothing for
 * the booking. Never sent and never remembered (`rememberTicks` would outlive the fixture and reach the rental screen),
 * so a seed short of every item posts nothing.
 */
export function useItemTicks(booking: BookingCustomer, now: Date, seed?: Ticks) {
  const queryClient = useQueryClient();
  // Back on this screen in the same run: the server's ticks, or the phone's whose send failed (offered again).
  const kept = rememberedTicks(booking.number);
  const [posted, setPosted] = useState<Received | null>(kept?.logged ? kept.received : null);
  const [draft, setDraft] = useState<Ticks>(kept && !kept.logged ? ticksOf(kept.received) : kept ? {} : (__DEV__ && seed) || {});
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(Boolean(kept && !kept.logged));

  const send = async (body: Received) => {
    setSending(true);
    setFailed(false);
    // Kept before the send: the rental screen's prompt to report what was Not here must not depend on the signal.
    rememberTicks(booking.number, body, false);
    try {
      const answer = await postReceived(booking.number, body);
      rememberTicks(booking.number, answer, true);
      setPosted(answer);
      // Ticks that land after the code are when Renit files its report on what is missing (ENG-337), and the rental
      // screen doesn't poll: read the booking again. `booking` here is the day-of render's, always `ready`.
      void queryClient.invalidateQueries(bookingQueryKey(booking.number));
      const same = (a: number[], b: number[]) => [...a].sort().join() === [...b].sort().join();
      if (same(answer.got, body.got) && same(answer.not_here, body.not_here)) {
        track("handover_items_ticked", { booking: booking.number, not_here: answer.not_here.length });
      }
    } catch (error) {
      const failure = apiError(error);
      if (failure?.code === "validation_error") {
        // The booking's items are not the ones on screen: read it again and tick afresh.
        setDraft({});
        toast.error("Your ticks didn't go through", { message: "The items of this booking changed. Tick them again." });
      } else {
        setFailed(true);
        toast.error("Your ticks didn't reach Renit", { message: dayErrorText(failure, now) });
      }
      if (failure && failure.status > 0) void queryClient.invalidateQueries(bookingQueryKey(booking.number));
    } finally {
      setSending(false);
    }
  };

  const tick = (line: BookingLine, value: Tick) => {
    if (posted || sending) return;
    const next = { ...draft, [line.id]: value };
    setDraft(next);
    const body = receivedBody(booking, next);
    if (body) void send(body);
  };

  const undo = (line: BookingLine) => {
    if (posted || sending) return;
    setFailed(false);
    setDraft((ticks) => Object.fromEntries(Object.entries(ticks).filter(([id]) => Number(id) !== line.id)));
  };

  const retry = () => {
    const body = receivedBody(booking, draft);
    if (body && !posted && !sending) void send(body);
  };

  const ticks = posted ? ticksOf(posted) : draft;
  return { ticks, posted, sending, failed, done: receivedBody(booking, ticks) !== null, tick, undo, retry };
}

/**
 * CT-34a, "Collect these 3 items". `open`: ticks can be sent (from two hours before the window, as the server allows);
 * before then the buttons wait and `closedNote` says when. `onNotHere` opens the sheet for that item instead of ticking it.
 */
export function CollectItems({
  booking,
  ticks,
  sent,
  sending,
  failed,
  open,
  closedNote,
  onTick,
  onUndo,
  onNotHere,
  onRetry,
}: {
  booking: BookingCustomer;
  ticks: Ticks;
  sent: boolean;
  sending: boolean;
  /** The last send failed: the code shows anyway, and the ticks can go again. */
  failed: boolean;
  open: boolean;
  closedNote: string | null;
  onTick: (line: BookingLine) => void;
  onUndo: (line: BookingLine) => void;
  onNotHere: (line: BookingLine) => void;
  onRetry: () => void;
}) {
  const { color } = useTheme();
  const live = liveLines(booking);
  // 06 2089:35964 "Collect items": the header, its line and the rows 8 apart; the rows are 2.1 Item rows with no card
  // around them (REVIEW b3-02), a hairline between each.
  return (
    <View style={{ gap: space.sm }}>
      <Text role="sectionTitle" accessibilityRole="header">
        {`Collect these ${live.length} items`}
      </Text>
      <Text fontSize="text-sm" lineHeight={20} tone="body">
        {sent
          ? "Your ticks are with Renit."
          : (open ? null : closedNote) ??
            `Tap Undo if you ticked the wrong item. Your code shows once all ${live.length} are ticked.`}
      </Text>
      <View>
        {live.map((line, index) => {
          const tick = ticks[line.id];
          return (
            <ItemRow
              key={line.id}
              compact
              first={index === 0}
              title={line.product.title}
              image={line.product.cover_image}
              right={tick === "got" ? <CheckCircleIcon size={22} color={color.success} accessibilityLabel="Got it" /> : null}
            >
              {tick ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
                  <Pill label={tick === "got" ? "Got it" : "Not here"} tone={tick === "got" ? "success" : "warning"} />
                  {sent ? null : (
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={`Undo: ${line.product.title}`}
                      disabled={sending}
                      onPress={() => onUndo(line)}
                      // The frame's 76 row holds a 20pt word; the slop takes it to the 44pt floor.
                      hitSlop={UNDO_SLOP}
                    >
                      <Text fontSize="text-sm" lineHeight={20} fontWeight="font-semibold" tone="brand">
                        Undo
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              ) : (
                <View style={{ flexDirection: "row", gap: space.sm }}>
                  <StatusChip
                    label="Got it"
                    accessibilityLabel={`Got it: ${line.product.title}`}
                    disabled={!open || sending}
                    onPress={() => onTick(line)}
                  />
                  <StatusChip
                    label="Not here"
                    accessibilityLabel={`Not here: ${line.product.title}`}
                    disabled={!open || sending}
                    onPress={() => onNotHere(line)}
                  />
                </View>
              )}
            </ItemRow>
          );
        })}
      </View>
      {failed ? <TextButton label="Your ticks didn't reach Renit. Send them again" disabled={sending} onPress={onRetry} /> : null}
    </View>
  );
}

const UNDO_SLOP = { top: 12, bottom: 12, left: 12, right: 12 };

type Choice = "ask" | "take" | "refuse";

/** 06 2089:36846's sheet (666) less its 21pt home-indicator strip. */
const NOT_HERE_HEIGHT = 666 - 21;

/**
 * A radio choice with a line under it: the "Not here" sheet's three, the problem report's two. 06 2089:36846 "Choices":
 * padded 16, 12 between the radio and the words, a SemiBold 16/24 title over 14/20 at 70%; chosen, `brandPanel` with a
 * 2pt `brand` edge. `ring="line"` (ENG-431, opt-in): an unchosen radio in `line` as 36846 draws it; 07 2089:33643 draws
 * its own radio (ENG-432), so the default keeps `inputLine`. `look="thin"` (ENG-432, 07 2089:33643's "Choice"s): a 1pt
 edge in both states (80 high) and a 20 radio, a 6pt inside `brand` ring when chosen, else a 2pt `inputLine` one.
 */
export function ChoiceRow({
  title,
  sub,
  selected,
  onPress,
  ring = "input",
  look,
}: {
  title: string;
  sub: string;
  selected: boolean;
  onPress: () => void;
  ring?: "input" | "line";
  look?: "thin";
}) {
  const { color } = useTheme();
  const thin = look === "thin";
  return (
    <TouchableOpacity
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      activeOpacity={0.8}
      onPress={onPress}
      style={{
        flexDirection: "row",
        gap: 12,
        padding: 16,
        borderRadius: radius.input,
        borderWidth: selected && !thin ? 2 : 1,
        borderColor: selected ? color.brand : color.line,
        backgroundColor: selected ? color.brandPanel : color.surface,
      }}
    >
      <View
        style={{
          width: thin ? 20 : 22,
          height: thin ? 20 : 22,
          borderRadius: radius.full,
          borderWidth: thin && selected ? 6 : 2,
          borderColor: selected ? color.brand : ring === "line" ? color.line : color.inputLine,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {selected && !thin ? <View style={{ width: 10, height: 10, borderRadius: radius.full, backgroundColor: color.brand }} /> : null}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text fontSize="text-md" lineHeight={24} fontWeight="font-semibold">
          {title}
        </Text>
        <Text fontSize="text-sm" lineHeight={20} tone="body">
          {sub}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

/**
 * CT-45a, "The lens isn't here?": Ask the shop (a call; it may still be in the car), Take the rest and report (the item is
 * ticked Not here and the code shows for the rest; the server files the report on it once the code is typed, ENG-337),
 * or Refuse everything (today's refusal at the door, for every item). `callNumber`: the shop's, once calls are open.
 */
export const NotHereSheet = forwardRef<
  BottomSheetModal,
  {
    booking: BookingCustomer;
    line: BookingLine | null;
    /** The other items' ticks: one already Not here is not part of "the rest". */
    ticks: Ticks;
    callNumber: string | null;
    canRefuse: boolean;
    onTake: (line: BookingLine) => void;
    onRefuse: () => void;
  }
>(({ booking, line, ticks, callNumber, canRefuse, onTake, onRefuse }, ref) => {
  const { isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [choice, setChoice] = useState<Choice>("ask");
  const copy = line ? notHereCopy(booking, line, ticks) : null;
  const dismiss = () => (ref && "current" in ref ? ref.current?.dismiss() : undefined);

  const go = () => {
    if (!line) return;
    if (choice === "ask") {
      if (callNumber) {
        void Linking.openURL(telUrl(callNumber)).catch(() =>
          toast.error("The call could not be started", { message: "Check that this phone can make calls." })
        );
      }
      return;
    }
    dismiss();
    if (choice === "take") onTake(line);
    else onRefuse();
  };

  // 06 2089:36846: the sheet less the frame's 21pt home-indicator strip, which `insets.bottom` stands in for (the
  // RefuseSheet pattern). Longer words scroll; the footer stays at the foot.
  return (
    <CustomBottomSheetModal ref={ref} isDark={isDark} snapPoints={[NOT_HERE_HEIGHT + insets.bottom]} frame onDismiss={() => setChoice("ask")}>
      {copy ? (
        <>
          <SheetHeader title={copy.title} grabber={false} />
          <View style={{ paddingTop: 8, paddingHorizontal: SCREEN_GUTTER, paddingBottom: 24, gap: 16 }}>
            <Text fontSize="text-sm" lineHeight={20} tone="body">
              {copy.sub}
            </Text>
            <View accessibilityRole="radiogroup" style={{ gap: space.sm }}>
              <ChoiceRow {...copy.ask} ring="line" selected={choice === "ask"} onPress={() => setChoice("ask")} />
              {copy.take ? <ChoiceRow {...copy.take} ring="line" selected={choice === "take"} onPress={() => setChoice("take")} /> : null}
              {canRefuse ? <ChoiceRow {...copy.refuse} ring="line" selected={choice === "refuse"} onPress={() => setChoice("refuse")} /> : null}
            </View>
            {choice === "ask" && !callNumber ? (
              <Text fontSize="text-xs" lineHeight={16} tone="dim" style={{ textAlign: "center" }}>
                Calls open shortly before the arrival window. Renit's desk is on Get help.
              </Text>
            ) : null}
          </View>
          <View style={{ flex: 1 }} />
          <SheetFooter
            tone={choice === "refuse" ? "danger" : "default"}
            primary={{
              label: choice === "ask" ? `Call ${booking.shop.name}` : choice === "take" ? "Take the rest" : "Refuse everything",
              disabled: choice === "ask" && !callNumber,
              onPress: go,
            }}
          />
        </>
      ) : null}
    </CustomBottomSheetModal>
  );
});
