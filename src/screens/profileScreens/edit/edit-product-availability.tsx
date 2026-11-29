import { useProfile } from "@/backend/profile";
import { SubpageHeader } from "@/components/core";
import { NonScrollableContainer } from "@/components/core/non-scrollable-container";
import {
  DateRange,
  UnavailabilityEditor,
} from "@/components/post/unavailability-editor";
import { ListingAnswer, saveOutcome } from "@/lib/listing-edit";
import { toastSave } from "@/lib/save-toast";
import { toast } from "@/lib/toast";
import { RouteProps, useTypedNavigation } from "@/lib/types";
import { useRoute } from "@react-navigation/native";
import moment from "moment";
import React, { useMemo } from "react";

/**
 * Dev builds only (design fixtures, section 11): the calendar's "today" and a picked range not yet added
 * (2095:23328, 2095:23467). Initial state only; nothing is saved.
 */
type AvailabilityDesign = { today?: string; selected?: DateRange };

/**
 * Editing the unavailability of a product that already exists. The calendar is
 * shared with step 6 of the listing flow; this adapter owns the hydration from
 * the API's shape and the PATCH back to it.
 */
export default function EditProductAvailability() {
  const route = useRoute<RouteProps<"EditProductAvailability">>();
  const { name, dates_blocked } = route.params;
  const design = __DEV__ ? (route.params as { design?: AvailabilityDesign } | undefined)?.design : undefined;
  const navigation = useTypedNavigation();
  const { updateMyProductDetails, loading } = useProfile();

  const initialRanges = useMemo<DateRange[]>(
    () =>
      dates_blocked.map((date) => ({
        startDate: date.start_date,
        endDate: date.end_date,
      })),
    [dates_blocked]
  );

  const onSubmit = async (ranges: DateRange[]) => {
    // The editor already works in `YYYY-MM-DD`, but the hydrated ranges came
    // straight off the API, so they are normalised here rather than trusted.
    const normalised = ranges.map((range) => ({
      startDate: moment(range.startDate).format("YYYY-MM-DD"),
      endDate: moment(range.endDate || range.startDate).format("YYYY-MM-DD"),
    }));

    // Persisted through the PATCH below and nowhere else. This used to be
    // written into the old create wizard's shared draft, which leaked this
    // product's blocked dates into the owner's next new listing. That wizard
    // and its context are gone (ENG-10); new listings start with no blocked
    // dates and have their own draft (`list-draft-context`).
    try {
      const body = {
        blocked_dates: normalised.map((range) => ({
          start_date: range.startDate,
          end_date: range.endDate,
        })),
      };
      const answer = await updateMyProductDetails(name, body);

      // What the screen opened with: saving the same dates changes nothing.
      toastSave(saveOutcome({ before: { blocked_dates: dates_blocked }, sent: body, answer: answer as unknown as ListingAnswer }));
      navigation.navigate("editProduct", { id: name });
    } catch (error) {
      console.error("Failed to update product details:", error);
      // The PATCH is the only thing that persists this screen, so a failure has
      // to be said out loud; it used to fail into the console and leave the
      // customer looking at an unchanged screen.
      toast.error("We could not save those dates. Please try again.");
    }
  };

  return (
    <NonScrollableContainer>
      <SubpageHeader title="Edit unavailability" />

      <UnavailabilityEditor
        initialRanges={initialRanges}
        submitLabel="Update"
        onSubmit={onSubmit}
        submitting={loading}
        today={design?.today}
        initialSelection={design?.selected}
      />
    </NonScrollableContainer>
  );
}
