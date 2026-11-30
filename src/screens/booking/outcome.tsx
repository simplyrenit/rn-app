import {
  Alternatives,
  bookingQueryKey,
  fetchAlternatives,
  refundBookingAmount,
} from "@/backend/bookings";
import { useCart } from "@/backend/cart";
import { GetHelp } from "@/components/booking/get-help";
import { StillInCart } from "@/components/booking/items";
import { Notice, Panel, TextButton, Thumb } from "@/components/booking/parts";
import { PaymentsList } from "@/components/booking/payments-list";
import { useReadAt } from "@/components/booking/use-read-at";
import { Button, Skeleton, Text } from "@/components/core";
// By path: tests mock the barrel, and these kit pieces are not in their mocks.
import { SectionHeader } from "@/components/core/section-header";
import { StatusPill } from "@/components/core/status-pill";
import { aUnitLabel, plansOf, smallestPlan } from "@/lib/plans";
import { apiError } from "@/lib/api-error";
import {
  BookItem,
  BookingCustomer,
  bookingAmountCopy,
  money,
  outcomeCopy,
  rangeLabel,
  shopNameOf,
} from "@/lib/booking";
import { exitLine, isBasket, ownerCancelCopy, rentPaid, restOf } from "@/lib/booking-lines";
import { addFailure } from "@/lib/cart";
import { SCREEN_GUTTER, radius, space } from "@/lib/design-tokens";
import { useDistanceTo } from "@/lib/distance";
import { useTheme } from "@/lib/theme";
import { toast } from "@/lib/toast";
import { BackendProduct, useTypedNavigation } from "@/lib/types";
import { useRoute } from "@react-navigation/native";
import React, { useRef, useState } from "react";
import { ScrollView, TouchableOpacity, View } from "react-native";
import { CalendarIcon, ChevronRightIcon, ClockIcon } from "react-native-heroicons/outline";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery, useQueryClient } from "react-query";

/**
 * The same item from another owner: who, how far, its smallest plan's price (ENG-281), and "Ask this owner". 2089:32732
 * "Other owner": no card around it (REVIEW b3-02), 16 above and below. The price is the code's `aUnitLabel`
 * ("₹600 a day"; the frame writes "₹600/day").
 */
function OtherOwner({ product, onAsk }: { product: BackendProduct; onAsk: () => void }) {
  const otherPlan = smallestPlan(plansOf(product));
  const distance = useDistanceTo(product.coordinates);
  return (
    <View style={{ paddingVertical: 16, gap: 16 }}>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <Thumb uri={product.cover_image} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text fontSize="text-md" fontWeight="font-semibold" numberOfLines={2}>
            {product.title}
          </Text>
          <Text fontSize="text-sm" lineHeight={20} tone="body">
            {[shopNameOf(product), distance].filter(Boolean).join(" · ")}
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <Text fontSize="text-md" fontWeight="font-bold">
              {otherPlan ? aUnitLabel(otherPlan) : `${money(product.rate)} a day`}
            </Text>
            {product.live_booking ? <StatusPill label="Live booking" tone="success" /> : null}
          </View>
        </View>
      </View>
      <Button variant="outline" size="compact" onPress={onAsk} accessibilityLabel={`Ask ${shopNameOf(product)}`}>
        Ask this owner
      </Button>
    </View>
  );
}

/** A section of the outcome: the kit Section header 8 below its top and 12 above what it introduces (2089:32732). */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ paddingTop: 8, gap: 12 }}>
      {/* "Other dates for this {title}" is one line at 390 (2089:32732) and wraps at 360 dp rather than being cut. */}
      <SectionHeader title={title} gutter={false} flush titleLines={2} />
      {children}
    </View>
  );
}

/**
 * BK-09 and BK-10, "Your request": the owner said no, did not answer, or (after
 * accepting) cancelled or did not come. The customer is told plainly why, what
 * happens to their money, and what they can do next: other dates for this item,
 * the same item from other owners, or the ₹99 back now.
 *
 * Renit never moves a booking by itself. Picking one of the options starts a
 * new request, and the ₹99 moves to it while the pick-by time has not passed.
 */
export function Outcome({ booking }: { booking: BookingCustomer }) {
  const navigation = useTypedNavigation();
  const { color } = useTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  // D46, CT-47: the shop couldn't give one item of a basket, and says which.
  const copy = { ...outcomeCopy(booking), ...ownerCancelCopy(booking) };
  const Icon = copy.icon === "clock" ? ClockIcon : CalendarIcon;
  const basket = isBasket(booking);
  // Dev builds only (a design fixture's crop of the long page, 05 2089:32732): where to scroll once laid out. A release
  // build constant-folds `__DEV__` and never reads it.
  const route = useRoute();
  const scrollY = __DEV__ ? (route.params as { design?: { scrollY?: number } } | undefined)?.design?.scrollY : undefined;
  const scroll = useRef<ScrollView>(null);
  const seedScroll = scrollY
    ? () => requestAnimationFrame(() => scroll.current?.scrollTo({ y: scrollY, animated: false }))
    : undefined;

  const options = useQuery<Alternatives>(["booking-alternatives", booking.number], () =>
    fetchAlternatives(booking.number)
  );
  const { refetch } = options;

  // When the pick-by time passes the ₹99 stops moving and is refunded: read both again then.
  useReadAt(booking.pick_deadline_at, () => {
    void refetch();
    void queryClient.invalidateQueries(bookingQueryKey(booking.number));
  });

  const moves = options.data?.booking_amount_moves;
  const amountCard = bookingAmountCopy(booking, moves);

  /** A new request for these dates. The ₹99 moves to it while it still can. */
  const ask = (item: BookItem, firstDay: string, lastDay: string) => {
    const moved_from = moves ? booking.number : undefined;
    if (booking.delivery_mode === "pickup") {
      navigation.navigate("ReviewAndBook", {
        item,
        first_day: firstDay,
        last_day: lastDay,
        delivery_mode: "pickup",
        moved_from,
      });
    } else {
      // Delivery is priced per shop and address, so that choice is made again.
      navigation.navigate("BookingDates", { product: item.name, first_day: firstDay, last_day: lastDay, moved_from });
    }
  };

  const [refunding, setRefunding] = useState(false);
  const busy = useRef(false);
  const refundNow = async () => {
    if (busy.current) return;
    busy.current = true;
    setRefunding(true);
    try {
      queryClient.setQueryData(bookingQueryKey(booking.number), await refundBookingAmount(booking.number));
      void refetch();
    } catch (error) {
      const failure = apiError(error);
      // `stage_not_allowed`: it has already been refunded or moved. The booking says which.
      if (failure?.code === "stage_not_allowed") void queryClient.invalidateQueries(bookingQueryKey(booking.number));
      else toast.error("We couldn't start the refund", { message: failure?.message ?? "Check your connection and try again." });
    } finally {
      busy.current = false;
      setRefunding(false);
    }
  };

  // D46: with the rent paid the items left the cart, so the others can be booked again, and the missing one added back.
  const rest = booking.exit_line && rentPaid(booking) ? restOf(booking) : [];
  const missing = booking.exit_line && rentPaid(booking) ? exitLine(booking) : null;
  const { cart, add } = useCart();
  const [adding, setAdding] = useState(false);
  const addMissing = async () => {
    if (!missing?.product.name || adding) return;
    setAdding(true);
    // The cart groups by the shop's key, which a booking doesn't carry: the cart's own card for this shop when it has one.
    // The guess only lasts until the server's answer replaces the cart.
    const shop = cart?.cards.find((card) => card.shop.name === booking.shop.name)?.shop ?? {
      key: booking.shop.name,
      name: booking.shop.name,
      locality: booking.shop.locality,
      delivers: booking.delivery_mode !== "pickup",
      verified: false,
    };
    try {
      await add({
        product: {
          name: missing.product.name,
          title: missing.product.title,
          cover_image: missing.product.cover_image,
          rate: null,
          deposit: missing.deposit,
        },
        shop,
      });
      toast.success("Added to cart", { message: missing.product.title });
    } catch (error) {
      const failure = addFailure(apiError(error), booking.shop.name);
      toast[failure.severity](failure.title, { message: failure.message });
    } finally {
      setAdding(false);
    }
  };

  const sameItem: BookItem = {
    name: booking.product.name,
    title: booking.product.title,
    cover_image: booking.product.cover_image,
    shop_name: booking.shop.name,
  };
  const dates = options.data?.other_dates ?? [];
  const owners = options.data?.other_owners ?? [];

  return (
    <ScrollView
      ref={scroll}
      showsVerticalScrollIndicator={false}
      // Next frame, and again on layout (see confirming.tsx).
      onContentSizeChange={seedScroll}
      onLayout={seedScroll}
      contentContainerStyle={{
        paddingHorizontal: SCREEN_GUTTER,
        paddingTop: 16,
        paddingBottom: insets.bottom + 24,
        gap: 24,
      }}
    >
      <View style={{ alignItems: "center", gap: 12 }}>
        {/* Calm on purpose: a grey disc, no red. A refusal is about the dates, not the customer. */}
        <View
          style={{
            width: 72,
            height: 72,
            borderRadius: radius.full,
            backgroundColor: color.surfaceMuted,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon size={28} color={color.textBody} />
        </View>
        <Text role="screenTitle" accessibilityRole="header" style={{ textAlign: "center" }}>
          {copy.title}
        </Text>
        <Text fontSize="text-sm" lineHeight={20} tone="body" style={{ textAlign: "center" }}>
          {copy.body}
        </Text>
      </View>

      <Panel style={{ padding: 16, gap: 4 }}>
        <Text fontSize="text-md" fontWeight="font-semibold">
          {amountCard.title}
        </Text>
        <Text fontSize="text-sm" lineHeight={20} tone="body">
          {amountCard.body}
        </Text>
      </Panel>

      {basket ? (
        // A basket gets no other owners or dates from the server (§3.3); its items wait in the cart, or are booked again.
        <>
          <StillInCart booking={booking} movedFrom={moves ? booking.number : undefined} />
          {rest.length ? (
            <Button
              onPress={() =>
                navigation.navigate("BookingDates", {
                  products: rest,
                  first_day: booking.first_day,
                  last_day: booking.last_day,
                })
              }
            >
              Book the rest
            </Button>
          ) : null}
          {missing ? (
            <Button variant="outline" loading={adding} disabled={adding} onPress={() => void addMissing()}>
              {`Add the ${missing.product.title} to cart`}
            </Button>
          ) : null}
        </>
      ) : options.isLoading ? (
        <View accessible accessibilityRole="progressbar" accessibilityLabel="Looking for other options" style={{ gap: space.sm }}>
          <Skeleton width="100%" height={52} />
          <Skeleton width="100%" height={140} />
        </View>
      ) : options.isError ? (
        <Notice icon="warning">
          {"We couldn't load other dates and owners. "}
          <Text fontSize="text-sm" fontWeight="font-bold" tone="brand" accessibilityRole="button" onPress={() => void refetch()}>
            Try again
          </Text>
        </Notice>
      ) : dates.length === 0 && owners.length === 0 ? (
        <Notice>There are no other dates or owners to offer for this item right now.</Notice>
      ) : (
        <>
          {dates.length > 0 ? (
            <Section title={`Other dates for this ${booking.product.title}`}>
              {dates.map((range) => {
                const label = rangeLabel(range.first_day, range.last_day);
                return (
                  <TouchableOpacity
                    key={range.first_day}
                    accessibilityRole="button"
                    accessibilityLabel={`Ask for ${label}`}
                    activeOpacity={0.7}
                    onPress={() => ask(sameItem, range.first_day, range.last_day)}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 8,
                      paddingVertical: 14,
                      paddingHorizontal: 16,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: color.line,
                      backgroundColor: color.surface,
                    }}
                  >
                    <CalendarIcon size={20} color={color.brandText} />
                    <Text fontSize="text-md" fontWeight="font-semibold" style={{ flex: 1 }}>
                      {label}
                    </Text>
                    <ChevronRightIcon size={20} color={color.textDim} />
                  </TouchableOpacity>
                );
              })}
            </Section>
          ) : null}

          {owners.length > 0 ? (
            <Section title="The same item from other owners">
              {owners.map((product) => (
                <OtherOwner
                  key={product.name}
                  product={product}
                  onAsk={() =>
                    ask(
                      {
                        name: product.name,
                        title: product.title,
                        cover_image: product.cover_image ?? null,
                        shop_name: shopNameOf(product),
                      },
                      booking.first_day,
                      booking.last_day
                    )
                  }
                />
              ))}
            </Section>
          ) : null}
        </>
      )}

      {/* Each payment and each refund, with where it is going and when to expect it (N16). */}
      <PaymentsList booking={booking} />

      {booking.can.includes("refund_now") ? (
        <TextButton
          label={`No thanks, refund my ${money(booking.money.booking_amount)}`}
          onPress={refundNow}
          disabled={refunding}
        />
      ) : null}

      <GetHelp booking={booking} layout="list" />
    </ScrollView>
  );
}
