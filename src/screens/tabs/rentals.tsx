import { useBookings } from "@/backend/bookings";
import { Pill, SummaryCard } from "@/components/booking/parts";
import { EmptyState, NonScrollableContainer, Skeleton, SubpageHeader, Text } from "@/components/core";
import { Segments } from "@/components/shop/segments";
import ProfilePreAuth from "@/components/profile/pre-auth/profile-pre-auth";
import { useGlobalContext } from "@/context/global-context";
import {
  BookingCustomer,
  bookingLabel,
  RENTALS_LISTS,
  RentalsList,
  rentalNextLine,
  rentalSubLine,
  rentalsEmpty,
  stagePill,
} from "@/lib/booking";
import { basketNextLine, moreBadge } from "@/lib/booking-lines";
import { SCREEN_GUTTER } from "@/lib/design-tokens";
import { useTheme } from "@/lib/theme";
import { useTypedNavigation } from "@/lib/types";
import ShopHome from "@/screens/shop/home";
import { useFocusEffect, useRoute } from "@react-navigation/native";
import React, { useCallback, useMemo, useState } from "react";
import { FlatList, RefreshControl, TouchableOpacity, View } from "react-native";
import { CalendarIcon, ClockIcon, ExclamationTriangleIcon } from "react-native-heroicons/outline";

// 06 2089:30076: 8 from the Top bar to the segments, 12 from them to the first card and between cards.
const GAP = 12;

/** Dev-only seed (ENG-431 design fixtures): the list the tab opens on (2089:30215 opens on Past). */
type RentalsDesign = { list?: RentalsList };

/** One booking: the product, the shop and dates, its stage, and the next thing to do. */
function RentalCard({ booking, onPress }: { booking: BookingCustomer; onPress: () => void }) {
  const { color } = useTheme();
  const pill = stagePill(booking);
  // A partial accept names how many of the items the rent is for (cart plan §3.7).
  const next = basketNextLine(booking) ?? rentalNextLine(booking);
  const sub = rentalSubLine(booking);
  const number = bookingLabel(booking.number);
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={[booking.product.title, pill.label, sub, number, next].filter(Boolean).join(". ")}
      accessibilityHint="Opens the booking"
      activeOpacity={0.7}
      onPress={onPress}
    >
      {/* 06 "Rental card": the Summary card with 100% lines, an inset thumb and the brand "Next step" strip. */}
      <SummaryCard
        title={booking.product.title}
        image={booking.product.cover_image}
        more={moreBadge(booking)}
        lines={[sub, number]}
        lineTone="default"
        thumbInset={6}
        footerTone="brand"
        right={<Pill label={pill.label} tone={pill.tone} />}
        footer={
          next ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <ClockIcon size={16} color={color.brandText} />
              <Text fontSize="text-sm" lineHeight={20} fontWeight="font-semibold" style={{ flex: 1 }}>
                {next}
              </Text>
            </View>
          ) : undefined
        }
      />
    </TouchableOpacity>
  );
}

/**
 * BK-12, the Rentals tab: the customer's bookings and where each one stands.
 * It has the place the Chat tab had (decision T-01). Tapping a booking opens
 * the `Booking` screen, which draws whatever stage the server says it is in.
 *
 * Two lists, as the server keeps them: Active (every booking still open,
 * soonest first) and Past. Each is asked for by itself, a page at a time; the
 * phone never fetches everything and sorts it into lists. The one on screen is
 * read again every time the tab comes into view, so a booking that moved on
 * while the customer was elsewhere is never shown at its old stage.
 */
/**
 * The screen's frame: a safe-area container of its own, or, inside the shop's own
 * container (a merchant's third segment), none. Two safe-area views on top of each
 * other each pad for the status bar, which left a blank band under the segments
 * (review round 1, finding 8).
 */
function Frame({ embedded, children }: { embedded?: boolean; children: React.ReactNode }) {
  return embedded ? <View style={{ flex: 1 }}>{children}</View> : <NonScrollableContainer>{children}</NonScrollableContainer>;
}

function MyRentals({ embedded = false }: { embedded?: boolean }) {
  const navigation = useTypedNavigation();
  const { color, isDark } = useTheme();
  const { authTokens, isAuthenticated, userDetailsFailed, fetchUserDetails } = useGlobalContext();
  const route = useRoute();
  const design = __DEV__ ? (route.params as { design?: RentalsDesign } | undefined)?.design : undefined;
  const [list, setList] = useState<RentalsList>(design?.list ?? "open");
  const open = useBookings(true, list === "open");
  const past = useBookings(false, list === "past");
  const query = list === "open" ? open : past;
  const { refetch } = query;
  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      // Disabled (signed out, or the profile is not in yet) there is nothing to read.
      if (isAuthenticated) void refetch();
    }, [isAuthenticated, refetch])
  );

  const shown = useMemo(() => (query.data?.pages ?? []).flatMap((page) => page.results), [query.data]);
  // The same on every answer, whichever list it was for.
  const counts = (open.data ?? past.data)?.pages[0]?.counts;

  // The kit Top bar on the tab (30076); under the shop's segments (30544) the title is body text, 12 above the list's
  // segments, as the frame draws it.
  const heading = embedded ? (
    <View style={{ paddingHorizontal: SCREEN_GUTTER, paddingBottom: GAP }}>
      <Text accessibilityRole="header" role="screenTitle">
        Rentals
      </Text>
    </View>
  ) : (
    <SubpageHeader variant="tab-title" title="Rentals" />
  );

  if (!authTokens || !isAuthenticated) {
    return (
      <Frame embedded={embedded}>
        <View style={{ flex: 1 }}>
          {heading}
          <ProfilePreAuth isDarkMode={isDark} />
        </View>
      </Frame>
    );
  }

  // The list cannot start without the profile's username; if the profile failed
  // nothing retries it, which is an error and not a long wait.
  const profileFailed = query.isIdle && userDetailsFailed;
  const loading = (query.isLoading || query.isIdle) && !profileFailed;
  const failed = !query.data && (query.isError || profileFailed);
  const retry = () => void (profileFailed ? fetchUserDetails() : refetch());
  const empty = rentalsEmpty(list);

  return (
    <Frame embedded={embedded}>
      {heading}
      <View style={{ flex: 1, paddingHorizontal: SCREEN_GUTTER }}>
        {/* The shop's own Segments (ENG-433): track surfaceMuted r12, padding 4, the chosen one canvas r9 with a hairline. */}
        <View style={{ paddingTop: embedded ? 0 : 8, paddingBottom: GAP }}>
          <Segments
            options={RENTALS_LISTS.map(({ key, label }) => {
              const count = counts?.[key];
              return { key, label, accessibilityLabel: count === undefined ? label : `${label}, ${count}` };
            })}
            value={list}
            onChange={setList}
          />
        </View>

        {loading ? (
          <View
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel="Loading your rentals"
            accessibilityState={{ busy: true }}
            style={{ gap: GAP }}
          >
            <Skeleton width="100%" height={124} />
            <Skeleton width="100%" height={124} />
            <Skeleton width="100%" height={88} />
          </View>
        ) : failed ? (
          // 06 2089:30410: the kit Empty state on the lavender disc with a brand icon (not the danger wash), centred in
          // the same area as the empty list, 24 above the tab bar.
          <View style={{ flex: 1, justifyContent: "center", paddingBottom: 24 }}>
            <EmptyState
              icon={<ExclamationTriangleIcon size={32} color={color.brandText} />}
              title="We couldn't load your rentals"
              body="Check your connection and try again."
              actionLabel="Try again"
              onAction={retry}
            />
          </View>
        ) : (
          <FlatList
            data={shown}
            keyExtractor={(booking) => booking.number}
            renderItem={({ item }) => (
              <RentalCard booking={item} onPress={() => navigation.navigate("Booking", { number: item.number })} />
            )}
            showsVerticalScrollIndicator={false}
            // The next page, when the end of this one comes into view.
            onEndReachedThreshold={0.4}
            onEndReached={() => {
              if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
            }}
            ListFooterComponent={
              query.isFetchingNextPage ? <Skeleton width="100%" height={88} /> : null
            }
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={async () => {
                  setRefreshing(true);
                  try {
                    await refetch();
                  } finally {
                    setRefreshing(false);
                  }
                }}
                tintColor={color.textBody}
                colors={[color.brand]}
              />
            }
            ListEmptyComponent={
              <EmptyState
                icon={<CalendarIcon size={26} color={color.brandText} />}
                title={empty.title}
                body={empty.body}
                actionLabel={list === "open" ? "Browse listings" : undefined}
                onAction={list === "open" ? () => navigation.navigate("MainTabs", { screen: "Home" }) : undefined}
              />
            }
            contentContainerStyle={{
              gap: GAP,
              // The tab bar is in the layout below this list; no bar-height padding.
              paddingBottom: 24,
              flexGrow: shown.length ? 0 : 1,
              justifyContent: shown.length ? "flex-start" : "center",
            }}
          />
        )}
      </View>
    </Frame>
  );
}

/**
 * The Rentals tab. A merchant's phone opens it on the shop (Today and Bookings,
 * ENG-210) with their own rentals one tap away; everyone else sees their rentals
 * as before. An owner who is not a merchant reaches the shop from Profile.
 */
export default function Rentals() {
  const { userDetails } = useGlobalContext();
  return userDetails?.account_type === "merchant" ? <ShopHome mine={<MyRentals embedded />} /> : <MyRentals />;
}
