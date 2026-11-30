import { setDayStatus, startRental } from "@/backend/handover";
import { shopBookingQueryKey, useShopBooking } from "@/backend/shop-ring";
import { refreshShop } from "@/backend/shop-today";
import { GetHelp } from "@/components/booking/get-help";
import { BookingLoadError, BookingLoading, MoneyLine, Notice, TextButton } from "@/components/booking/parts";
import { useAppActive } from "@/components/booking/use-app-active";
import { useServerNow } from "@/components/booking/use-server-now";
import { CODE_LENGTH, CodeInput } from "@/components/capture/code";
import { MomentSets } from "@/components/capture/moment-sets";
import { RecordCardBody, liftedAction, useRecord } from "@/components/capture/record-card";
import type { RecordState } from "@/lib/capture";
import { BarAction, BottomBar, Button, Chip, ListRow, StatusPill, SubpageHeader, Text } from "@/components/core";
import { NonScrollableContainer } from "@/components/core/non-scrollable-container";
import { CallButton, useGuardedTap } from "@/components/handover/parts";
import { apiError } from "@/lib/api-error";
import { SLOW_POLL_MS } from "@/lib/booking";
import { otherSetOffered, recordWanted } from "@/lib/capture";
import {
  callCopy,
  captured,
  codeErrorText,
  codeIsClosed,
  codeOpensCopy,
  dayBlock,
  dayErrorText,
  mapsUrl,
  noShowCopy,
  reached,
  statusButtons,
  statusNote,
} from "@/lib/day-of";
import { SCREEN_GUTTER, radius } from "@/lib/design-tokens";
import { successFeedback } from "@/lib/haptics";
import { BookingShop } from "@/lib/shop-booking";
import { handoverCopy, handoverSteps, payoutPending, payoutWaits, recordFirstNote, startedCopy } from "@/lib/shop-handover";
import { courierOf } from "@/lib/shop-courier";
import { useTheme } from "@/lib/theme";
import { toast } from "@/lib/toast";
import { RouteProps, useTypedNavigation } from "@/lib/types";
import { BodyTitle, BookingDetailsRow, CourierPack, Heading, ShopDayDesign, Steps, bodyStyle, useSeedScroll } from "@/screens/shop/courier";
import { BasketRecord } from "@/components/shop/basket-record";
import { basketTitle, isBasket } from "@/lib/shop-lines";
import { useIsFocused, useRoute } from "@react-navigation/native";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Linking, Platform, ScrollView, View } from "react-native";
import { BanknotesIcon, CheckCircleIcon, ClockIcon } from "react-native-heroicons/outline";
import { useQueryClient } from "react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";

function Handover({
  booking,
  receivedAt,
  watching,
  design,
}: {
  booking: BookingShop;
  receivedAt: number;
  watching: boolean;
  design?: ShopDayDesign;
}) {
  const navigation = useTypedNavigation();
  const { color } = useTheme();
  const queryClient = useQueryClient();
  // NonScrollableContainer already lifts the screen above the iOS keyboard and leaves the
  // bottom edge to the screen: the last button clears the home indicator here.
  const insets = useSafeAreaInsets();
  // Moved on twice a minute: the buttons and the no-show row open by the clock.
  const now = useServerNow(booking.server_time, receivedAt, 30_000);
  const { running, run } = useGuardedTap();
  const { number } = booking;
  const first = booking.customer.first_name;
  const day = dayBlock(booking);
  const flags = captured(booking, "handover");
  // The shop's own handover record and, if the customer's phone failed, theirs. One rule
  // (`recordState`): it can be made and finished for as long as the server takes it, so
  // after the code too. The payout waits for the shop's own, and the card says so.
  const names = { title: `${booking.product.title} · ${first}`, other: first };
  // Cart: a booking of several items is recorded item by item (MR-06b, MR-09).
  const basket = isBasket(booking);
  const record = useRecord({ moment: "handover", role: "owner", booking, receivedAt, stake: payoutPending(booking), ...names });
  const theirRecord = useRecord({ moment: "handover", role: "owner", forOther: true, booking, receivedAt, ...names });
  // Dev seed (design fixture 2094:23133): the typed digits, so the bar's "Start the rental" is live.
  const [code, setCode] = useState(design?.code ?? "");
  const [round, setRound] = useState(0);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [closed, setClosed] = useState(false);

  const can = (action: string) => booking.can.includes(action);
  const copy = handoverCopy(booking, now);
  const ready = booking.stage === "ready" && !booking.exit;
  const started = booking.stage !== "ready" && !booking.exit;
  const recorded = flags.mine || Boolean(record.draft?.sealed);
  // The server holds the code step until the shop's own record is in (D-14): its `can` then lacks it, after the window opens.
  const waitsForRecord = ready && !booking.claim_open && !can("enter_handover_code") && !flags.mine && reached(day.call_from, now);
  const noShow = noShowCopy("owner", day, first, now);
  const key = shopBookingQueryKey(number);
  // The server's `can` follows the record once it is complete: read the booking again when the shop's own draft is done.
  const mineDone = Boolean(record.draft?.done && !record.draft.awaitingCode);
  // A basket's shots reach the server as they go up, and the code opens once every item's are in (D19): read again.
  const synced = record.draft?.synced;
  useEffect(() => {
    if (mineDone || synced) void queryClient.invalidateQueries(shopBookingQueryKey(number));
  }, [mineDone, synced, queryClient, number]);
  const map = mapsUrl(booking.customer.coordinates, first, Platform.OS === "ios");
  const sendingStatus = running && running !== "code" ? running : null;

  /** After any refusal the booking is read again: its stage on the server is the truth. */
  const reread = (failure: ReturnType<typeof apiError>) => {
    if (failure && failure.status > 0) void queryClient.invalidateQueries(key);
  };

  const tapStatus = (status: "on_my_way" | "running_late" | "i_am_here") =>
    run(status, async () => {
      try {
        queryClient.setQueryData(key, await setDayStatus<BookingShop>(number, status));
      } catch (error) {
        const failure = apiError(error);
        toast.error("That didn't go through", { message: dayErrorText(failure, now) });
        reread(failure);
      }
    });

  const start = () =>
    run("code", async () => {
      if (code.length !== CODE_LENGTH) return;
      setCodeError(null);
      try {
        queryClient.setQueryData(key, await startRental(number, code));
        refreshShop(queryClient);
        successFeedback();
      } catch (error) {
        const failure = apiError(error);
        setCodeError(codeErrorText(failure, now));
        setClosed(codeIsClosed(failure));
        setCode("");
        setRound((r) => r + 1);
        if (failure?.code !== "wrong_code" && failure?.code !== "code_locked") reread(failure);
      }
    });

  const after = started ? startedCopy(booking, now) : null;
  const waits = started ? payoutWaits(booking) : null;
  const statusOff = !can("set_status") || !reached(day.call_from, now);
  const note = statusNote(day, now);
  const codeShows = ready && (can("enter_handover_code") || waitsForRecord) && !booking.claim_open;
  const startDisabled = running !== null || waitsForRecord || code.length !== CODE_LENGTH;
  // NEW · sticky bar (2094:23337, 23133): the shop's own record's "open" button takes the bar while it has one, and
  // "Start the rental" then stays in the code block; otherwise the bar is "Start the rental" (plan §1.4).
  const skip: RecordState[] = basket ? ["start", "continue", "uploading"] : [];
  const lifted = liftedAction(record, skip);
  const bar: BarAction | null =
    lifted ??
    (codeShows && !closed
      ? { label: "Start the rental", onPress: () => void start(), loading: running === "code", disabled: startDisabled }
      : null);
  const seed = useSeedScroll(design?.scrollY);

  return (
    <>
      <ScrollView
        {...seed}
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={bodyStyle(bar ? 0 : insets.bottom)}
      >
        <BodyTitle title={basket ? basketTitle("handover", booking, first) : copy.title} sub={copy.sub} />

        {booking.exit ? (
          <Notice icon="info">This booking has ended. Open it to see what happened.</Notice>
        ) : null}

        {/* 2094:23133 "Who": white, r12, 1px line, p16, gap 8 (b3-02: one border, no Panel around it). */}
        <View style={{ padding: 16, gap: 8, borderRadius: radius.button, borderWidth: 1, borderColor: color.line, backgroundColor: color.surface }}>
          <Text fontSize="text-md" lineHeight={24} fontWeight="font-bold">
            {copy.who}
          </Text>
          {copy.pills.length > 0 ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {copy.pills.map((pill) => (
                <StatusPill key={pill.label} label={pill.label} tone={pill.tone} />
              ))}
            </View>
          ) : null}
          {copy.address ? (
            // 2094:23337 "Deliver to (opens Maps)": SemiBold 14/20 in brand purple.
            <Text
              fontSize="text-sm"
              lineHeight={20}
              fontWeight="font-semibold"
              tone="brand"
              selectable
              accessibilityRole={map ? "link" : undefined}
              onPress={map ? () => void Linking.openURL(map).catch(() => toast.error("Maps could not be opened")) : undefined}
            >
              {`Deliver to: ${copy.address}`}
            </Text>
          ) : null}
        </View>

        {ready ? (
          <View style={{ gap: 12 }}>
            <Heading>{copy.letKnow}</Heading>
            {/* Kit Chips that hug their labels, 8 apart; the row is at 60% while closed (2094:23337). One tap at a time:
                no chip takes a tap while one is sending, before calls open or when the server does not offer it. */}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, opacity: statusOff ? 0.6 : 1 }}>
              {statusButtons("owner", booking.delivery_mode).map((button) => {
                const sending = sendingStatus === button.status;
                const off = statusOff || sendingStatus !== null;
                return (
                  <Chip
                    key={button.status}
                    label={button.label}
                    selected={day.my_status === button.status}
                    leading={sending ? <ActivityIndicator size="small" color={color.brandText} /> : undefined}
                    onPress={off ? undefined : () => void tapStatus(button.status)}
                    accessibilityLabel={button.label}
                    accessibilityState={{ disabled: off, selected: day.my_status === button.status, busy: sending }}
                    hitSlop={{ top: 2, bottom: 2 }}
                  />
                );
              })}
            </View>
            {note ? (
              <Text fontSize="text-xs" lineHeight={16} tone="dim" style={{ textAlign: "center" }}>
                {note}
              </Text>
            ) : null}
            {/* 2094:23133 / 23337: the note 12 under the button. */}
            <CallButton copy={callCopy("owner", day, first, now)} noteGap={12} />
          </View>
        ) : null}

        <View style={{ gap: 12 }}>
          <Heading>At the handover</Heading>
          <Steps steps={handoverSteps(booking, recorded)} />
        </View>

        {booking.claim_open ? (
          <Notice tone="warning" icon="clock">
            {`${first} reported the item as not as described. Renit decides by the end of tomorrow, and the code is paused until then.`}
          </Notice>
        ) : null}

        {/* Not tied to the stage: after the code the record is still taken, and the payout
            waits for it (review r1 #1). A basket's own record is drawn item by item below. */}
        <RecordCardBody record={record} skip={skip} lift />
        {basket ? <BasketRecord booking={booking} moment="handover" record={record} complete={flags.mine} watching={watching} /> : null}
        <RecordCardBody record={theirRecord} />

        {(recorded || flags.theirs) && !basket ? (
          <MomentSets
            number={number}
            moment="handover"
            side="owner"
            otherName={first}
            otherTitle={`${first}'s`}
            // Read again only while a set is still to come and the server still takes one.
            poll={watching && recordWanted("handover", booking) && !(flags.mine && flags.theirs)}
            variant="shop"
          />
        ) : null}

        {recorded && otherSetOffered("handover", booking, flags.theirs, theirRecord.draft) ? (
          <TextButton label={`${first}'s phone can't record?`} onPress={theirRecord.open} />
        ) : null}

        {codeShows ? (
          <View style={{ gap: 12 }}>
            <Heading>{copy.codeTitle}</Heading>
            <Text fontSize="text-sm" lineHeight={20} tone="body">
              {copy.codeSub}
            </Text>
            {waitsForRecord ? (
              <Notice tone="warning" icon="warning">
                {basket
                  ? `Opens when every item's shots are in. ${first} ticks each item on their phone, then shows you the code.`
                  : recordFirstNote(record.state === "uploading")}
              </Notice>
            ) : null}
            {closed ? (
              // Renit's desk can issue a new code while the two people are still at the counter (review r1 #10).
              <TextButton
                label={`${first} has a new code? Type it`}
                onPress={() => {
                  setClosed(false);
                  setCodeError(null);
                }}
              />
            ) : (
              <CodeInput
                fill
                initialValue={design?.code}
                round={round}
                disabled={running === "code" || waitsForRecord}
                onChange={(value) => (setCode(value), setCodeError(null))}
              />
            )}
            {codeError ? (
              <Text fontSize="text-sm" tone="danger" accessibilityRole="alert" style={{ textAlign: "center" }}>
                {codeError}
              </Text>
            ) : null}
            {/* The bar carries it, unless the shop's own record has taken the bar (§1.4). */}
            {closed || !lifted ? null : (
              <Button onPress={() => void start()} loading={running === "code"} disabled={startDisabled}>
                Start the rental
              </Button>
            )}
            <Text fontSize="text-xs" lineHeight={16} tone="dim" style={{ textAlign: "center" }}>
              {`If ${first}'s phone is off and the code can't be shown, Renit's desk can finish the handover by phone.`}
            </Text>
          </View>
        ) : null}

        {ready && !can("enter_handover_code") && !booking.claim_open && !reached(day.call_from, now) ? (
          <Notice icon="info">
            {codeOpensCopy(first, day, now)}
          </Notice>
        ) : null}

        {after ? (
          // 2094:23454 "Rental started card": successWash, r12, p16, gap 16; the icons in black at 20, the check-circle at 24.
          <View style={{ gap: 16, padding: 16, borderRadius: radius.button, backgroundColor: color.successWash }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <CheckCircleIcon size={24} color={color.success} />
              <Text fontSize="text-md" lineHeight={24} fontWeight="font-bold" tone="success" style={{ flex: 1 }}>
                {after.title}
              </Text>
            </View>
            {after.payout ? (
              <View style={{ flexDirection: "row", gap: 8 }}>
                <BanknotesIcon size={20} color={color.text} />
                <Text fontSize="text-md" lineHeight={24} style={{ flex: 1 }}>
                  {after.payout}
                </Text>
              </View>
            ) : null}
            {waits ? (
              <Text fontSize="text-sm" lineHeight={20} tone="body">
                {waits}
              </Text>
            ) : null}
            <MoneyLine label="Renit's fee" amount={after.fee.charged} struck={after.fee.struck ?? undefined} note={after.fee.note} />
            {after.dueBack ? (
              <View style={{ flexDirection: "row", gap: 8 }}>
                <ClockIcon size={20} color={color.text} />
                <Text fontSize="text-md" lineHeight={24} style={{ flex: 1 }}>
                  {after.dueBack}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {ready ? (
          // Kit List row, full bleed, padded so it hugs its text (2094:23133 / 23337 "List row · Kabir hasn't come?":
          // 390×110, p12/24, a three-line sub). Closed, it is disabled (told to screen readers, takes no tap) and drawn
          // as the frames draw it: label and sub at 60%, the chevron kept.
          <View style={{ marginHorizontal: -SCREEN_GUTTER }}>
            <ListRow
              label={noShow.title}
              subLabel={noShow.sub ?? undefined}
              // Three lines at 390 as drawn; four is room for 360 dp, where the padded row grows instead of cutting it off.
              subLines={4}
              padded
              chevron
              labelTone={!noShow.open || !can("no_show") ? "dim" : "default"}
              disabled={!noShow.open || !can("no_show")}
              accessibilityLabel={noShow.sub ? `${noShow.title} ${noShow.sub}` : noShow.title}
              onPress={() =>
                navigation.navigate("BookingReport", {
                  number,
                  kind: "no_show",
                  role: "owner",
                  name: first,
                  mode: booking.delivery_mode,
                })
              }
            />
          </View>
        ) : null}

        <GetHelp booking={booking} layout="list" padded />
        <BookingDetailsRow number={number} />
      </ScrollView>
      {bar ? <BottomBar primary={bar} /> : null}
    </>
  );
}

/**
 * SH-08 and SH-09, the shop's handover: who is coming and when, the preset
 * buttons the shop sees (the waiting side sees two, decision A-36), Call, the
 * capture, both sets side by side, and typing the customer's code, which starts
 * the rental and the owner's payout. The payout itself waits for the owner's
 * record to upload, and the screen says so. "They did not come" opens thirty
 * minutes after the window, by the server's clock, with a photo.
 */
export default function ShopHandoverScreen() {
  const { params } = useRoute<RouteProps<"ShopHandover">>();
  // Dev-only seed from a design fixture (section 09): read under __DEV__, so a release build never takes one.
  const design = __DEV__ ? (params as { design?: ShopDayDesign }).design : undefined;
  const focused = useIsFocused();
  const active = useAppActive();
  const watching = focused && active;
  const query = useShopBooking(params.number);
  const { refetch } = query;
  const booking = query.data;
  const courier = booking ? courierOf(booking) : null;

  useEffect(() => {
    if (watching) void refetch();
  }, [watching, refetch]);

  // On the day the customer's taps and their record change this screen; a push says so too.
  const waiting = watching && booking?.stage === "ready" && !booking.exit;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => void refetch(), SLOW_POLL_MS);
    return () => clearInterval(timer);
  }, [waiting, refetch]);

  return (
    <NonScrollableContainer>
      <SubpageHeader title="Handover" />
      {booking ? (
        courier ? (
          // B1: Renit's courier carries it, and the shop never meets the customer.
          <CourierPack booking={booking} courier={courier} receivedAt={query.dataUpdatedAt} watching={watching} design={design} />
        ) : (
          <Handover booking={booking} receivedAt={query.dataUpdatedAt} watching={watching} design={design} />
        )
      ) : query.isError ? (
        <BookingLoadError error={query.error} what="this booking" onRetry={() => void refetch()} />
      ) : (
        <BookingLoading label="Loading the booking" />
      )}
    </NonScrollableContainer>
  );
}
