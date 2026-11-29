import { useProfile } from "@/backend/profile";
import { StaticContainer, SubpageHeader, Text } from "@/components/core";
import { MyProductCard } from "@/components/core/my-product-card";
import { NonScrollableContainer } from "@/components/core/non-scrollable-container";
import { HeldChange, ListingPrompts, ListingStatusPill, listingStatusReason } from "@/components/product/listing-status";
import { pendingLine, readPendingEdit } from "@/lib/listing-edit";
import { useGlobalContext } from "@/context/global-context";
import { listingPrompts, resolveListingStatus } from "@/lib/listing-status";
import { BackendProduct, useTypedNavigation } from "@/lib/types";
import { useFocusEffect } from "@react-navigation/native";
import React, { useCallback, useState } from "react";
import { RefreshControl, Share } from "react-native";
import { EmptyState } from "@/components/core";
import { ShareIcon, Squares2X2Icon } from "react-native-heroicons/outline";
import {
  ActivityIndicator,
  FlatList,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import ProfilePreAuth from "@/components/profile/pre-auth/profile-pre-auth";
import { SCREEN_GUTTER, colors } from "@/lib/design-tokens";
import { useTheme } from "@/lib/theme";
import { toast } from "@/lib/toast";
import useOwner from "@/backend/owner";
import { withSource } from "@/lib/attribution";


// 2093:22122 `Grid (2 columns, gap 18)`: 24 above each row and between rows, 18 between the columns, 32 at the end.
const GRID_GAP = 18;
const ROW_GAP = 24;
const GRID_BOTTOM = 32;
/** The frame's share row: 52pt, its hairline inside. */
const SHARE_ROW_HEIGHT = 52;
/** 2093:22478 `Empty`: the empty state starts 140 under the share row. */
const EMPTY_TOP = 140;

const MyProductScreen: React.FC = () => {
  /**
   * An exact column width. Two cards at "48.5%" plus an 18pt gap comes to more
   * than the row, so the right-hand card was clipped against the screen edge.
   * Read from the live window, not once at import: a display-size or
   * split-screen change after launch left the columns sized for the old width.
   */
  const { width: windowWidth } = useWindowDimensions();
  const columnWidth = (windowWidth - SCREEN_GUTTER * 2 - GRID_GAP) / 2;
  const { authTokens, isAuthenticated, userDetails } = useGlobalContext();
  const { getOwnerDetails } = useOwner();
  const [shopUrl, setShopUrl] = useState<string | null>(null);
  const [myProducts, setMyProducts] = useState<BackendProduct[]>([]);
  const [nextProductLink, setNextProductLink] = useState<string | null>(null);
  const { color, isDark } = useTheme();
  const router = useTypedNavigation();
  const { getMyProducts } = useProfile();
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await fetchProducts();
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  const fetchProducts = useCallback(async (link?: string) => {
    if (!isAuthenticated || isLoading) {
      return;
    }
    setIsLoading(true);
    try {
      const data = await getMyProducts(link);
      setMyProducts(prev => [...prev, ...(data.results ?? [])]);
      setNextProductLink(data.links.next);
    } catch (error) {
      console.error("Error fetching products:", error);
    } finally {
      setIsLoading(false)
    }
  }, [isLoading]);

  useFocusEffect(
    React.useCallback(() => {
      if (!isAuthenticated) {
        return;
      }
      setMyProducts([]);
      fetchProducts();
      // The shop's public page for the share sheet (ENG-344), read here so Share opens at once.
      if (userDetails?.username) {
        void getOwnerDetails(userDetails.username).then((owner) => setShopUrl(owner?.shop_url ?? null));
      }
    }, [isAuthenticated, userDetails?.username])
  );

  const goToProfile = () =>
    router.navigate("MainTabs", {
      screen: "Profile",
    });

  const handleShare = async () => {
    const line = `My listings on Renit — ${myProducts.length} ${
      myProducts.length === 1 ? "item" : "items"
    } to rent${shopUrl ? `\n${withSource(shopUrl, "wa")}` : ""}`;
    try {
      await Share.share({ message: line });
    } catch {
      toast.error("Couldn’t open the share sheet");
    }
  };

  // "My products", sentence case as the 2.1 frame names it; this screen said
  // "My listings" at 28pt.
  const header = <SubpageHeader
      title="My products"
      onBack={goToProfile}
      backLabel="Back to profile"
    />;

  /**
   * The frame's row under the header: the action in words, the share glyph on the
   * right, and a hairline closing it. It replaces the bare glyph that sat in the
   * header, which said nothing about what it would share.
   */
  const shareRow = (
    <TouchableOpacity
      onPress={handleShare}
      accessibilityRole="button"
      accessibilityLabel="Share entire catalogue"
      accessibilityHint="Opens the system share sheet"
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        minHeight: SHARE_ROW_HEIGHT,
        paddingHorizontal: SCREEN_GUTTER,
        borderBottomWidth: 1,
        borderBottomColor: color.line,
      }}
    >
      <Text fontSize="text-md" fontWeight="font-medium">Share entire catalogue</Text>
      <ShareIcon size={24} color={color.textBody} strokeWidth={1.5} />
    </TouchableOpacity>
  );

  if (!authTokens || !isAuthenticated) {
    return (
      <StaticContainer width={100}>
        {header}
        <ProfilePreAuth isDarkMode={isDark} />
      </StaticContainer>
    );
  }

  return (
    <NonScrollableContainer>
      {header}
      {shareRow}

      <FlatList
        style={{ width: "100%" }}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={color.textBody}
            colors={[colors.dark.brand]}
          />
        }
        data={myProducts}
        ListEmptyComponent={
          <View style={{ paddingTop: EMPTY_TOP }}>
            <EmptyState
              icon={<Squares2X2Icon size={26} color={color.brandText} />}
              title="You haven't listed anything yet"
              body="List something you already own and it will show up here."
              actionLabel="List an item"
              // The only fill on the screen, as 2093:22478 draws its Action.
              actionTone="primary"
              onAction={() => router.navigate("MainTabs")}
            />
          </View>
        }
        ListFooterComponent={nextProductLink ? () => isLoading ? (
          <View>
            <ActivityIndicator color={color.text} />
          </View>
        ) : <View>
          <Text>Load More</Text>
        </View> : undefined}
        onEndReached={nextProductLink ? () => fetchProducts(nextProductLink) : undefined}
        keyExtractor={(item, index) => `${index}_${item.name}`}
        numColumns={2}
        columnWrapperStyle={{
          justifyContent: "flex-start",
          paddingHorizontal: SCREEN_GUTTER,
          marginTop: ROW_GAP,
          gap: GRID_GAP,
        }}
        contentContainerStyle={{ paddingBottom: GRID_BOTTOM }}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => {
          // Only the failing states were ever labelled, so a published listing
          // was told apart from a broken one by the absence of a badge. Every
          // row now says what state it is in, in one place and one language.
          const status = resolveListingStatus(item.status);
          const pending = readPendingEdit(item.pending_edit);
          // Placed by this screen rather than the pill: 4 under it and uncapped,
          // as the flagged tile draws it (2093:22122 `Reason`).
          const reason = status ? listingStatusReason(status, item.flag_reasons, item.waits_for_text) : null;
          // The whole cell is one touchable now, which reads only its own label:
          // the lines drawn under the card are said through it.
          const a11yExtra = [reason, pendingLine(pending), ...listingPrompts(item).map((prompt) => `${prompt}.`)]
            .filter(Boolean)
            .join(" ");
          return (
            <View style={{ width: columnWidth }}>
              <MyProductCard
                id={item.name}
                image={item.cover_image}
                title={item.title}
                location={item.location}
                price={item.rate}
                plans={item.plans}
                isDarkMode={isDark}
                status={status}
                width="100%"
                a11yExtra={a11yExtra || undefined}
              >
                {status ? (
                  <View style={{ gap: 4 }}>
                    <ListingStatusPill status={status} />
                    {reason ? (
                      <Text fontSize="text-xs" tone="body">
                        {reason}
                      </Text>
                    ) : null}
                  </View>
                ) : null}
                {/* A change that waits over the version customers see: which fields, and why. */}
                <HeldChange pending={pending} compact />
                {/* "Confirm your price" and "Add its worth": the two things an old
                    listing still wants from its owner. */}
                <ListingPrompts product={item} />
              </MyProductCard>
            </View>
          );
        }}
      />
    </NonScrollableContainer>
  );
};

export default MyProductScreen;
