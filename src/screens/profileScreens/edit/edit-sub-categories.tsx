import { useProfile } from "@/backend/profile";
import { NonScrollableContainer } from "@/components/core/non-scrollable-container";
import { SubpageHeader } from "@/components/core";
import { TaxonomyList } from "@/components/post/taxonomy-list";
import { categoryDisplayName } from "@/lib/category-icons";
import { categoryPayload } from "@/lib/list-flow/payload";
import { ListingItems, itemsWithCategory } from "@/lib/included-items";
import { ListingAnswer, PendingEdit, saveOutcome } from "@/lib/listing-edit";
import { toastSave } from "@/lib/save-toast";
import { toast } from "@/lib/toast";
import { RouteProps, Subcategory, useTypedNavigation } from "@/lib/types";
import { useRoute } from "@react-navigation/native";
import React, { useState } from "react";
import { View } from "react-native";

/**
 * The PATCH that re-files a product, shared with the category screen's search
 * so a search result saves exactly as picking the row here does.
 */
export function useSaveSubcategory(
  name: string,
  currentCategoryId?: number | null,
  pending?: PendingEdit | null,
  liveItems?: ListingItems | null,
  /** Dev-only design seed: the row drawn busy on first render (2095:23240). */
  initialSaving: string | null = null
) {
  const navigation = useTypedNavigation();
  const { updateMyProductDetails } = useProfile();
  // Which row is saving. `useProfile`'s own `loading` is shared by every call
  // the hook exposes, so it cannot say *which* subcategory is in flight.
  const [saving, setSaving] = useState<string | null>(initialSaving);

  const save = async (category: string, subcategory: Subcategory, busyKey = subcategory.title) => {
    if (saving) return;
    setSaving(busyKey);

    try {
      const body = {
        category: categoryPayload({
          id: subcategory.id,
          parent: category,
          title: subcategory.title,
        }),
        ...itemsWithCategory(subcategory.id, currentCategoryId ?? null, pending, liveItems),
      };
      const answer = await updateMyProductDetails(name, body);

      // What the screen opened with: choosing the category the listing already has changes nothing.
      // And the change that waited, so a category held beside it, or one put back, is not read as "nothing".
      const before = currentCategoryId ? ({ category: { id: currentCategoryId }, pending_edit: pending ?? null } as ListingAnswer) : null;
      toastSave(saveOutcome({ before, sent: body, answer: answer as unknown as ListingAnswer }));
      navigation.navigate("editProduct", { id: name });
    } catch (error) {
      console.error("Failed to update product details:", error);
      // Selecting a row is the whole screen; a failure that only reached the
      // console left the customer tapping a row that appeared to do nothing.
      toast.error("We could not change the category. Please try again.");
    } finally {
      setSaving(null);
    }
  };

  return { save, saving };
}

/**
 * Re-filing an existing product under a different subcategory. The list is
 * shared with step 2 of the listing flow; this adapter owns the PATCH.
 */
export default function EditSubCategories() {
  const route = useRoute<RouteProps<"EditSubCategories">>();
  const navigation = useTypedNavigation();
  const { name, category, subcategories, categoryId, pending, liveItems } = route.params;
  const design = __DEV__ ? (route.params as { design?: { saving?: string } } | undefined)?.design : undefined;
  const { save, saving } = useSaveSubcategory(name, categoryId, pending, liveItems, design?.saving ?? null);

  return (
    <NonScrollableContainer>
      <View style={{ flex: 1 }}>
        <SubpageHeader title="Edit sub category" />

        <TaxonomyList
          // 2095:23240: the 56 context row with its hairline, and the rows without their leading icon.
          variant="screen"
          contextLabel={categoryDisplayName(category)}
          onContextPress={() => navigation.goBack()}
          hideIcon
          items={subcategories}
          onSelect={(subcategory) => save(category, subcategory)}
          busyTitle={saving}
        />
      </View>
    </NonScrollableContainer>
  );
}
