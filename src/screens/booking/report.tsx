import { bookingQueryKey } from "@/backend/bookings";
import { reportNoShow, reportOwnerAbsent } from "@/backend/handover";
import { shopBookingQueryKey } from "@/backend/shop-ring";
import { refreshShop } from "@/backend/shop-today";
import { Notice } from "@/components/booking/parts";
import { BottomBar, SubpageHeader, Text } from "@/components/core";
import { NonScrollableContainer } from "@/components/core/non-scrollable-container";
import { EvidencePhoto, PhotoRow, discardEvidence, uploadEvidence } from "@/components/handover/photo-row";
import { useGuardedTap } from "@/components/handover/parts";
import { apiError } from "@/lib/api-error";
import { BookingCustomer } from "@/lib/booking";
import { dayErrorText, ownerAbsentKey, reportCopy } from "@/lib/day-of";
import { SCREEN_GUTTER } from "@/lib/design-tokens";
import { BookingShop } from "@/lib/shop-booking";
import { useTheme } from "@/lib/theme";
import { toast } from "@/lib/toast";
import { RouteProps, useTypedNavigation } from "@/lib/types";
import { useRoute } from "@react-navigation/native";
import React, { useState } from "react";
import { ScrollView, View } from "react-native";
import { useQueryClient } from "react-query";

/**
 * "They did not come", from either side, and the customer's "Owner did not come"
 * at the return. One photo, taken on the spot with the camera, then the report.
 * The clock is the server's: it refuses a report made too early and says from
 * when (`too_early`). After the report the booking is read from the answer, and
 * after any refusal it is read again.
 */
export default function ReportScreen() {
  const { params } = useRoute<RouteProps<"BookingReport">>();
  const { number, kind, role } = params;
  const navigation = useTypedNavigation();
  const queryClient = useQueryClient();
  const { dangerStrong } = useTheme().color;
  const { running, run } = useGuardedTap();
  // Dev only (ENG-434, the route-param seed): a design fixture's photo, so 2095:23918 draws "photo taken" without the
  // camera; and (ENG-432) a refusal already said, so 07 2089:25800 draws "This opens at 6:30 pm." without a send (the
  // words come from `dayErrorText`, which reads the device clock). `camera` is read by CameraOffNotice. Release builds
  // constant-fold `__DEV__`, so the seed is never read there.
  const design = __DEV__ ? (params as { design?: { photos?: EvidencePhoto[]; error?: string } }).design : undefined;
  const [photos, setPhotos] = useState<EvidencePhoto[]>(design?.photos ?? []);
  const [error, setError] = useState<string | null>(design?.error ?? null);
  // The customer's report (07 2089:25685 / 25743 / 25800) groups the title with its words 4 apart and the photo heading
  // with its row 12 apart; the shop's (09 2095:23918) keeps the Body's 16 between all of them.
  const customer = role === "customer";
  const copy = reportCopy(kind, role, params.name ?? "The customer", params.mode ?? "pickup");
  const sending = running !== null;
  const key = role === "customer" ? bookingQueryKey(number) : shopBookingQueryKey(number);

  const send = () =>
    run("send", async () => {
      setError(null);
      try {
        const [photo] = await uploadEvidence(photos.slice(0, 1), `${number}-${kind}`);
        if (kind === "owner_absent") {
          queryClient.setQueryData(key, (await reportOwnerAbsent(number, photo)).booking);
          // Noted for the rental and return screens, which say that it was reported (review r1 #11).
          queryClient.setQueryData(ownerAbsentKey(number), new Date().toISOString());
        } else if (role === "customer") {
          queryClient.setQueryData(key, await reportNoShow<BookingCustomer>(number, photo));
        } else {
          queryClient.setQueryData(key, await reportNoShow<BookingShop>(number, photo));
          refreshShop(queryClient);
        }
        // The photo is on Renit's bucket now: its copy on the phone has done its work.
        discardEvidence(photos);
        // Both Rentals lists start with this key.
        void queryClient.invalidateQueries("bookings");
        toast.success(copy.done);
        // Back to the screen this was opened from, which now draws what the booking has become.
        navigation.navigate(role === "customer" ? "Booking" : "ShopHandover", { number });
      } catch (failure) {
        const refused = apiError(failure);
        setError(refused ? dayErrorText(refused, new Date()) : "The photo did not upload. Check your connection and try again.");
        if (refused && refused.status > 0) void queryClient.invalidateQueries(key);
      }
    });

  return (
    <NonScrollableContainer>
      <SubpageHeader title={copy.header} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        // 09 2095:23918 / 07 2089:25743: Body 8 above, 32 below, 16 between.
        contentContainerStyle={{ paddingHorizontal: SCREEN_GUTTER, paddingTop: 8, paddingBottom: 32, gap: 16 }}
      >
        <View style={{ gap: customer ? 4 : 16 }}>
          <Text role="screenTitle" accessibilityRole="header">
            {copy.title}
          </Text>
          <Text fontSize="text-sm" tone="body">
            {copy.body}
          </Text>
        </View>
        <View style={{ gap: customer ? 12 : 16 }}>
          <Text role="sectionTitle" accessibilityRole="header">
            {copy.photo}
          </Text>
          <PhotoRow
            photos={photos}
            // One photo is what the report takes: a new one replaces the last, whose file is cleared.
            onChange={(next) => {
              discardEvidence(photos.filter((old) => !next.slice(-1).some((kept) => kept.uri === old.uri)));
              setPhotos(next.slice(-1));
            }}
            addLabel={photos.length > 0 ? "Take it again" : "Take the photo"}
            disabled={sending}
            // 09 2095:23918 (owner/shop) draws R5; the customer's 07 2089:25743 keeps the default row.
            layout={customer ? "row" : "r5"}
          />
        </View>
        <Notice icon="info">Camera only: take it now, where you are waiting.</Notice>
      </ScrollView>
      {/* The bar is the kit's two buttons only, so a refusal is said just above it (07 2089:25800 "Error line (above
          bar)": Medium 14/20, 12 over the bar's hairline), where it stays in view whatever the scroll. */}
      {error ? (
        <Text
          fontSize="text-sm"
          fontWeight="font-medium"
          style={{ color: dangerStrong, marginHorizontal: SCREEN_GUTTER, marginBottom: 12 }}
          accessibilityRole="alert"
        >
          {error}
        </Text>
      ) : null}
      <BottomBar
        layout="secondary-primary"
        secondary={{ label: "Go back", onPress: () => navigation.goBack(), disabled: sending }}
        primary={{ label: copy.button, onPress: () => void send(), loading: sending, disabled: sending || photos.length === 0 }}
      />
    </NonScrollableContainer>
  );
}
