import { Button, EmptyState, ListRow, SubpageHeader, Text, useButtonLabelColor } from "@/components/core";
import { NonScrollableContainer } from "@/components/core/non-scrollable-container";
import { ConfirmSheet } from "@/components/core/confirm-sheet";
import { HeldChange, ListingPrompts, ListingStatusPill, listingStatusReason } from "@/components/product/listing-status";
import { ownerView, readPendingEdit } from "@/lib/listing-edit";
import { apiError } from "@/lib/api-error";
import { formatCurrency, softBreaks } from "@/lib/format";
import { plansOf, smallestPlan } from "@/lib/plans";
import { blockedDatesOf, hasPrice, openBookingMessage, resolveListingStatus } from "@/lib/listing-status";
import { BackendProduct, RouteProps, useTypedNavigation } from "@/lib/types";
import { BottomSheetModal } from "@gorhom/bottom-sheet";
import { useRoute } from "@react-navigation/native";
import { Image } from "expo-image";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, View } from "react-native";
import {
  AdjustmentsHorizontalIcon,
  ArchiveBoxIcon,
  CalendarIcon,
  ClipboardDocumentIcon,
  CubeIcon,
  DocumentTextIcon,
  ExclamationTriangleIcon,
} from "react-native-heroicons/outline";
import * as React from "react";
import { useGlobalContext } from "@/context/global-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useProfile } from "@/backend/profile";
import { useFocusEffect } from "@react-navigation/native";

import { useGetMyDetails } from "@/services/userQueries";
import { SCREEN_GUTTER, ink } from "@/lib/design-tokens";
import { useTheme } from "@/lib/theme";
import { toast } from "@/lib/toast";

/**
 * Dev builds only (design fixtures, section 11): the archive sheet open (2094:23806), and refused for an open booking
 * (2094:23925). Only initial local state; nothing here archives anything.
 */
type EditProductDesign = { sheet?: "archive"; archiveBlocked?: string };

// 2094:23609 `Header card` / `Summary` / `Edit rows`.
const COVER = 128;
const COVER_RADIUS = 12;
/** 2094:23771: the not-found state 200 under the top bar. */
const NOT_FOUND_TOP = 200;

const ARCHIVE_BODY =
  "Archiving takes this product out of search and out of My products. We keep it on record. You can’t archive a product while a booking on it is still open.";

/**
 * The header card's Archive (2094:23609 `Button`): the kit Destructive box with the outline archive-box before its
 * label, both in the Button's own (disabled-aware) label colour.
 */
function ArchiveLabel() {
  const labelColor = useButtonLabelColor();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      <ArchiveBoxIcon size={24} color={labelColor} strokeWidth={1.5} />
      <Text fontSize="text-sm" fontWeight="font-semibold" lineHeight={21} style={{ color: labelColor }}>
        Archive
      </Text>
    </View>
  );
}

const EditProductScreen: React.FC = () => {
  const route = useRoute<RouteProps<"editProduct">>();
  const design = __DEV__ ? (route.params as { design?: EditProductDesign } | undefined)?.design : undefined;
  const { theme } = useGlobalContext();
  const { color } = useTheme();
  const navigation = useTypedNavigation();

  const isDarkMode = theme === "dark";
  const router = useTypedNavigation();
  const { id } = route.params;
  const bottomSheetRef = useRef<BottomSheetModal>(null);
  const openBottomSheet = () => {
    setArchiveError(null);
    setArchiveBlocked(null);
    bottomSheetRef.current?.present();
  };
  const [product, setProduct] = useState<BackendProduct | null>(null);
  // Why the last archive attempt failed, shown in the sheet it was made from.
  const [archiveError, setArchiveError] = useState<string | null>(null);
  // An open booking on it: nothing to retry until that booking is over, so the sheet says why and dims its confirm.
  const [archiveBlocked, setArchiveBlocked] = useState<string | null>(design?.archiveBlocked ?? null);
  const [sheetReady, setSheetReady] = useState(false);
  const { getMyProductDetails, archiveMyProduct, loading } = useProfile();
  const { data: userData } = useGetMyDetails()
  const getProductDetails = async () => {
    const product = await getMyProductDetails(id);
    setProduct(product);
  };

  useFocusEffect(
    React.useCallback(() => {
      getProductDetails();
    }, [])
  );

  // A seeded sheet opens once, over the loaded product: `loading` is shared with the product fetch (the confirm would
  // spin), and gorhom needs the sheet's measured height first. It presents directly, as `openBottomSheet` would clear
  // the seeded blocked line.
  const seeded = useRef(false);
  useEffect(() => {
    if (design?.sheet !== "archive" || !product || loading || !sheetReady || seeded.current) return;
    const timer = setTimeout(() => {
      if (!navigation.isFocused()) return;
      seeded.current = true;
      bottomSheetRef.current?.present();
    }, 300);
    return () => clearTimeout(timer);
  }, [design?.sheet, product, loading, sheetReady]);

  // The next fixture is pushed over this screen, so what a seed opened closes when it loses focus.
  useFocusEffect(
    React.useCallback(() => {
      if (!design) return undefined;
      return () => bottomSheetRef.current?.dismiss();
    }, [design])
  );

  // Archiving keeps the product on record but takes it off search and off My
  // products. The server refuses while a booking on it is still open, and says
  // which ones.
  const handleArchive = async () => {
    setArchiveError(null);
    try {
      await archiveMyProduct(id);
    } catch (error) {
      const failure = apiError(error);
      if (failure?.code === "open_booking") {
        setArchiveBlocked(openBookingMessage(failure.details?.bookings as string[] | undefined));
      } else {
        setArchiveError(
          failure?.message ?? "We couldn't archive this product. Check your connection and try again."
        );
      }
      return;
    }
    bottomSheetRef.current?.dismiss();
    toast.success("Your product was archived.");
    navigation.navigate("myProducts");
  };

  const status = resolveListingStatus(product?.status);
  const reason = product && status ? listingStatusReason(status, product.flag_reasons, product.waits_for_text) : null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <NonScrollableContainer>
        <SubpageHeader title="Edit product" onBack={() => router.goBack()} />

        <ScrollView
          className="flex-1"
          contentContainerStyle={{ flexGrow: 1 }}
        >
          {/* The product fetch used to leave this screen either blank or
              reading "Product not found" while it was still in flight — a
              network wait with no acknowledgement reads as a dead screen. */}
          {loading && !product ? (
            <View className="flex-1 items-center justify-center py-20">
              <ActivityIndicator size="large" color={ink.brandText(isDarkMode)} />
            </View>
          ) : product ? (
            <>
              <View
                style={{
                  paddingTop: 16,
                  paddingHorizontal: SCREEN_GUTTER,
                  paddingBottom: 24,
                  gap: 16,
                  borderBottomWidth: 1,
                  borderBottomColor: color.line,
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 16 }}>
                  <Image
                    source={{ uri: product.cover_image }}
                    style={{ width: COVER, height: COVER, borderRadius: COVER_RADIUS }}
                    contentFit="cover"
                  />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text fontSize="text-base" fontWeight="font-bold">
                      {softBreaks(product.title)}
                    </Text>
                    <Text tone="dim" fontSize="text-sm">
                      {product.location}
                    </Text>
                    {hasPrice(product.rate) ? (
                      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 2 }}>
                        <Text fontSize="text-md" fontWeight="font-bold">
                          {formatCurrency(smallestPlan(plansOf(product))?.price ?? product.rate)}
                        </Text>
                        <Text fontSize="text-xs" tone="dim">{`/${smallestPlan(plansOf(product))?.unit ?? "day"}`}</Text>
                      </View>
                    ) : (
                      <Text fontSize="text-md" tone="dim">No price yet</Text>
                    )}
                    {status ? (
                      <View style={{ paddingTop: 8 }}>
                        <ListingStatusPill status={status} />
                      </View>
                    ) : null}
                  </View>
                </View>
                {/* A flagged owner opens this screen to fix the listing, so the
                    reason is shown in full where they will fix it. */}
                {reason ? (
                  <Text fontSize="text-sm" tone="body">
                    {reason}
                  </Text>
                ) : null}
                {/* A change of theirs that waits: which fields, and what to change. */}
                <HeldChange pending={readPendingEdit(product.pending_edit)} />
                <ListingPrompts product={product} />
                <Button variant="warning" size="compact" onPress={openBottomSheet} accessibilityLabel="Archive">
                  <ArchiveLabel />
                </Button>
              </View>
              <View style={{ paddingTop: 8 }}>
                <ListRow
                  leadingIcon={ClipboardDocumentIcon}
                  label="Category"
                  onPress={() =>
                    navigation.navigate("EditCategory", {
                      name: product.name,
                      categoryId: product.category?.id ?? null,
                      pending: readPendingEdit(product.pending_edit),
                      liveItems: {
                        included_items: product.included_items ?? [],
                        handover_only_items: product.handover_only_items ?? [],
                      },
                    })
                  }
                />
                <ListRow
                  leadingIcon={DocumentTextIcon}
                  label="Product details"
                  onPress={() =>
                    navigation.navigate("EditAboutProduct", {
                      // The listing as the server has it (the screen lays a waiting change over it, `ownerView`); the owner is
                      // the contact when the contact the owner sees is theirs.
                      data: (() => {
                        const view = ownerView(product);
                        return { ...product, isOwnerContact: `${userData?.first_name} ${userData?.last_name}` === view.contact_name && userData?.phone === view.contact_number };
                      })(),
                    })
                  }
                />
                {/* ENG-454: what comes with it is offered by the sub-category, so a listing without one has nothing to shape. */}
                {product.category?.id != null ? (
                  <ListRow
                    leadingIcon={CubeIcon}
                    label="What comes with it"
                    onPress={() => navigation.navigate("EditIncludedItems", { data: product })}
                  />
                ) : null}
                <ListRow
                  leadingIcon={AdjustmentsHorizontalIcon}
                  label="Product images"
                  onPress={() => {
                    // The photos as their owner sees them: waiting ones, if a change of photos waits.
                    const view = ownerView(product);
                    navigation.navigate("EditProductImages", {
                      images: view.images,
                      name: product.name,
                      coverImage: view.cover_image,
                    })
                  }}
                />
                <ListRow
                  leadingIcon={CalendarIcon}
                  label="Unavailability"
                  onPress={() => {
                    // `blocked_dates`, never `booked`: the contract keeps `booked`
                    // for the old meaning and the editor writes `blocked_dates`.
                    const dates = blockedDatesOf(product);
                    if (!dates) {
                      // Update sends the whole list and replaces the server's, so an
                      // answer without the field must not open the editor as "none".
                      toast.error("We couldn't load your unavailable dates", {
                        message: "Check your connection and try again.",
                      });
                      void getProductDetails();
                      return;
                    }
                    navigation.navigate("EditProductAvailability", {
                      dates_blocked: dates,
                      name: product.name,
                    });
                  }}
                />
              </View>
            </>
          ) : (
            // 2094:23771 draws the kit's brand disc with a danger glyph, not the error variant's red disc.
            <View style={{ paddingTop: NOT_FOUND_TOP }}>
              <EmptyState
                icon={<ExclamationTriangleIcon size={32} color={color.dangerStrong} />}
                title="Product not found"
              />
            </View>
          )}
        </ScrollView>
      </NonScrollableContainer>

      {/* The kit's Confirm destructive (REVIEW fix pass: red on neutral); the product summary row is gone (REVIEW
          "beyond the current app", 2026-11-23). */}
      <ConfirmSheet
        ref={bottomSheetRef}
        title="Archive product"
        body={ARCHIVE_BODY}
        confirmLabel="Archive product"
        tone="danger"
        loading={loading}
        onConfirm={handleArchive}
        error={archiveError ?? undefined}
        blocked={archiveBlocked ?? undefined}
        onReady={() => setSheetReady(true)}
      />
    </GestureHandlerRootView>
  );
};

export default EditProductScreen;
