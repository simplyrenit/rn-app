import { shopBookingQueryKey, useShopBooking } from "@/backend/shop-ring";
import { GetHelp } from "@/components/booking/get-help";
import { BookingLoadError, BookingLoading, Notice, TextButton } from "@/components/booking/parts";
import { useAppActive } from "@/components/booking/use-app-active";
import { useServerNow } from "@/components/booking/use-server-now";
import { ClaimRows } from "@/components/claims/claim-rows";
import { CodeBoxes } from "@/components/capture/code";
import { ReturnSets } from "@/components/capture/moment-sets";
import { RecordCardBody, Records, liftedAction, useRecord } from "@/components/capture/record-card";
import { BarAction, BottomBar, Button, SubpageHeader, Text } from "@/components/core";
import { NonScrollableContainer } from "@/components/core/non-scrollable-container";
import { SLOW_POLL_MS } from "@/lib/booking";
import { otherSetOffered, recordWanted } from "@/lib/capture";
import { problemState, reportUntilLine } from "@/lib/claims";
import type { RecordState } from "@/lib/capture";
import { useClaimKinds } from "@/backend/claims";
import { captured, dayBlock } from "@/lib/day-of";
import { BookingShop } from "@/lib/shop-booking";
import { payoutPending, recordFirstNote, reportFirstNote, returnCopy, shopReturnSteps } from "@/lib/shop-handover";
import { courierOf } from "@/lib/shop-courier";
import { RouteProps } from "@/lib/types";
import {
  BodyTitle,
  BookingDetailsRow,
  CourierReturn,
  Heading,
  ReportProblemRow,
  ReturnedCard,
  ShopDayDesign,
  Steps,
  bodyStyle,
  useSeedScroll,
} from "@/screens/shop/courier";
import { BasketRecord } from "@/components/shop/basket-record";
import { pluralize } from "@/lib/pluralize";
import { basketTitle, isBasket, liveLines } from "@/lib/shop-lines";
import { useIsFocused, useRoute } from "@react-navigation/native";
import React, { useEffect, useState } from "react";
import { useQueryClient } from "react-query";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

function Return({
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
  // NonScrollableContainer leaves the bottom edge to the screen: clear the home indicator.
  const insets = useSafeAreaInsets();
  const now = useServerNow(booking.server_time, receivedAt, 60_000);
  const { number } = booking;
  const first = booking.customer.first_name;
  const day = dayBlock(booking);
  const flags = captured(booking, "return");
  // The shop's return record and, if the customer's phone failed, theirs: one rule
  // (`recordState`). Both stay open after the customer's code, while the booking is
  // `returned`: it is the record a damage report rests on (review r1 #2).
  const names = { title: `${booking.product.title} · ${first}`, other: first };
  // Cart: a booking of several items is taken back item by item, each ticked Received (MR-10, D51).
  const basket = isBasket(booking);
  const record = useRecord({ moment: "return", role: "owner", booking, receivedAt, ...names });
  const theirRecord = useRecord({ moment: "return", role: "owner", forOther: true, booking, receivedAt, ...names });
  // What the shop tapped: "All good" or "Report a problem". Both show the code (decision A-35).
  // Dev seed (design fixture 2096:27115): the code already shown.
  const [verdict, setVerdict] = useState<"good" | "problem" | null>(design?.verdict ?? null);

  // Only a damage claim stops a second report: the kinds of the booking's claims are read (the claim rows read the same ones).
  const kinds = useClaimKinds(booking.claims);
  const copy = returnCopy(booking, now, kinds);
  // Nothing left of the deposit to claim against (A-50): the way on is Get help, shown beside the words, not at the foot of the page.
  const problem = problemState(booking, now, kinds);
  const nothingLeft = problem === "none_left" || problem === "forfeited";
  const out = booking.stage === "out" && !booking.exit;
  const recorded = flags.mine || Boolean(record.draft?.sealed);
  const code = "return_code" in day ? day.return_code : null;
  // The server shows the code once the shop's own record is complete: read the booking again when the shop's own draft is done.
  const queryClient = useQueryClient();
  const mineDone = Boolean(record.draft?.done && !record.draft.awaitingCode);
  // A basket's code shows once every item is ticked Received and its shots are in (T11): read again as they arrive.
  const synced = record.draft?.synced;
  useEffect(() => {
    if (mineDone || synced) void queryClient.invalidateQueries(shopBookingQueryKey(number));
  }, [mineDone, synced, queryClient, number]);

  const skip: RecordState[] = basket ? ["start", "continue", "uploading"] : [];
  const lifted = liftedAction(record, skip);
  const choosing = out && verdict === null;
  // NEW · sticky bar: the shop's own record's button while it has one (and the two choices stay in the body), else
  // CTA+Text while the shop chooses (2096:26964), "Report a problem" as the red link (plan §1.4).
  const bar: BarAction | null = lifted ?? (choosing ? { label: "All good · show my code", onPress: () => setVerdict("good"), disabled: !code } : null);
  const seed = useSeedScroll(design?.scrollY);

  return (
    <>
      <ScrollView
        {...seed}
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={bodyStyle(bar ? 0 : insets.bottom)}
      >
        <BodyTitle title={basket && out ? basketTitle("return", booking, first) : copy.title} sub={copy.sub} />

        {booking.exit ? <Notice icon="info">This booking has ended. Open it to see what happened.</Notice> : null}

        {copy.late ? (
          <Notice tone="warning" icon="clock">
            {copy.late}
          </Notice>
        ) : null}

        {copy.returned ? (
          <ReturnedCard title={copy.returned.title} body={copy.returned.body} />
        ) : (
          <Steps steps={shopReturnSteps(booking, recorded)} />
        )}

        {nothingLeft ? <GetHelp booking={booking} layout="list" padded /> : null}

        {/* A handover record that was never made or finished: the payout still waits for it,
            and an `out` booking lands here, so this is where it is found (review r1 #1). */}
        <Records role="owner" moments={["handover"]} booking={booking} receivedAt={receivedAt} stake={payoutPending(booking)} {...names} />

        <RecordCardBody record={record} skip={skip} lift />
        {basket && (out || booking.stage === "returned") ? (
          <BasketRecord booking={booking} moment="return" record={record} complete={flags.mine} watching={watching} />
        ) : null}
        <RecordCardBody record={theirRecord} />

        <ReturnSets
          number={number}
          side="owner"
          otherName={first}
          handoverDay={copy.handoverDay}
          returnDay={copy.returnDay}
          // Read again only while a set is still to come and the server still takes one.
          poll={watching && recordWanted("return", booking) && !(flags.mine && flags.theirs)}
          variant="shop"
        />

        {recorded && otherSetOffered("return", booking, flags.theirs, theirRecord.draft) ? (
          <TextButton label={`${first}'s phone can't record?`} onPress={theirRecord.open} />
        ) : null}

        {choosing && lifted ? (
          <View style={{ gap: 4 }}>
            <Button onPress={() => setVerdict("good")} disabled={!code}>
              All good · show my code
            </Button>
            <TextButton label="Report a problem" tone="danger" disabled={!code} onPress={() => setVerdict("problem")} />
          </View>
        ) : null}
        {choosing && !code ? (
          // The server shows the code only once the shop's own return record is in (D-14): said in the body, the bar's
          // buttons held meanwhile.
          <Text fontSize="text-sm" lineHeight={20} tone="body">
            {basket
              ? `Tick and record all ${pluralize(liveLines(booking).length, "item")} to finish the return.`
              : recordFirstNote(record.state === "uploading")}
          </Text>
        ) : null}

        {out && verdict === "problem" ? (
          <Notice tone="warning" icon="warning">
            {reportFirstNote(booking, now, kinds)}
          </Notice>
        ) : null}

        {out && verdict !== null && code ? (
          // 2096:27115 "Code card": no fill or edge (b3-02), gap 16; the boxes white with the brand edge.
          <View style={{ gap: 16 }}>
            <Heading>{copy.codeTitle}</Heading>
            <CodeBoxes code={code} variant="shop" />
            <Text fontSize="text-sm" lineHeight={20} tone="body">
              {copy.codeSub}
            </Text>
            <TextButton label="Hide the code" align="start" onPress={() => setVerdict(null)} />
          </View>
        ) : null}

        {/* The problem itself (SH-11): once the customer has typed the code the booking is `returned`, and
            the server's `can` offers `report_problem` for 24 hours, while something is left of the deposit. */}
        {booking.stage === "returned" && booking.can.includes("report_problem") ? (
          <ReportProblemRow number={number} sub={reportUntilLine(booking.report_problem_until, now)} />
        ) : null}

        <ClaimRows ids={booking.claims} role="owner" />

        {nothingLeft ? null : <GetHelp booking={booking} layout="list" padded />}
        <BookingDetailsRow number={number} />
      </ScrollView>
      {bar ? (
        <BottomBar
          layout="cta-text"
          primary={bar}
          secondary={
            lifted || !choosing
              ? undefined
              : { label: "Report a problem", tone: "danger", disabled: !code, onPress: () => setVerdict("problem") }
          }
        />
      ) : null}
    </>
  );
}

/**
 * SH-10, the shop's return: the handover set beside the return set, what was
 * included, then "All good · show my code" or "Report a problem". Either way the
 * code is shown first, so the customer can finish the return and late days never
 * start because of a dispute (decision A-35); the shop then has 24 hours to
 * report. The customer types the code on their phone, so this screen reads the
 * booking again while it is in front and moves on by itself when the code is in.
 */
export default function ShopReturnScreen() {
  const { params } = useRoute<RouteProps<"ShopReturn">>();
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

  // The customer types the code on their own phone: read until the booking says it is back.
  const waiting = watching && booking?.stage === "out" && !booking.exit;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => void refetch(), SLOW_POLL_MS);
    return () => clearInterval(timer);
  }, [waiting, refetch]);

  return (
    <NonScrollableContainer>
      <SubpageHeader title="Return" />
      {booking ? (
        courier ? (
          // B1: Renit's courier carries it, and the shop never meets the customer.
          <CourierReturn booking={booking} courier={courier} receivedAt={query.dataUpdatedAt} watching={watching} design={design} />
        ) : (
          <Return booking={booking} receivedAt={query.dataUpdatedAt} watching={watching} design={design} />
        )
      ) : query.isError ? (
        <BookingLoadError error={query.error} what="this booking" onRetry={() => void refetch()} />
      ) : (
        <BookingLoading label="Loading the booking" />
      )}
    </NonScrollableContainer>
  );
}
