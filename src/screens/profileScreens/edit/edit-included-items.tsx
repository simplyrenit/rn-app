import { useCategoryChecklist } from "@/backend/list-flow/checklist";
import { useProfile } from "@/backend/profile";
import { BottomBar, SubpageHeader } from "@/components/core";
import { NonScrollableContainer } from "@/components/core/non-scrollable-container";
import { IncludedItemsSection } from "@/components/list-flow/included-items";
import { HeldFormNotice } from "@/components/product/listing-status";
import { SCREEN_GUTTER, space } from "@/lib/design-tokens";
import { View } from "react-native";
import { ListingItems, itemsPayload } from "@/lib/included-items";
import { ListingAnswer, ownerView, pendingLine, readPendingEdit, saveOutcome, waitingCategoryId } from "@/lib/listing-edit";
import { toastSave } from "@/lib/save-toast";
import { toast } from "@/lib/toast";
import { RouteProps, useTypedNavigation } from "@/lib/types";
import { useRoute } from "@react-navigation/native";
import React, { useState } from "react";
import { KeyboardAwareScrollView } from "react-native-keyboard-aware-scroll-view";

/**
 * Edit what comes with a listing (ENG-454). It starts from the listing's own lists as its owner sees them (a waiting
 * change laid over, `ownerView`), and a save sends the two lists only when they come out changed: opened and saved as it
 * was, the listing keeps following its category's list.
 */
export default function EditIncludedItems() {
  const navigation = useTypedNavigation();
  const listing = useRoute<RouteProps<"EditIncludedItems">>().params.data;
  const data = ownerView(listing);
  const [start] = useState<ListingItems>(() => ({
    included_items: data.included_items ?? [],
    handover_only_items: data.handover_only_items ?? [],
  }));
  const [items, setItems] = useState<ListingItems>(start);
  const pending = readPendingEdit(listing.pending_edit);
  // A category change that waits is the one the owner sees, and the one these items will go with.
  const categoryId = waitingCategoryId(pending) ?? listing.category?.id ?? null;
  // The section reads the same query: one request.
  const { data: options } = useCategoryChecklist(categoryId);
  const { updateMyProductDetails, loading } = useProfile();

  const save = async () => {
    if (!options) return;
    const body = itemsPayload(options, start, items);
    if (Object.keys(body).length === 0) {
      toastSave({ kind: "nothing", title: "Nothing was changed" });
      navigation.goBack();
      return;
    }
    try {
      const answer = await updateMyProductDetails(listing.name, body);
      toastSave(saveOutcome({ before: listing as unknown as ListingAnswer, sent: body, answer: answer as unknown as ListingAnswer }));
      navigation.goBack();
    } catch {
      toast.error("We couldn't save what comes with it", { message: "Check your connection and try again." });
    }
  };

  return (
    <NonScrollableContainer>
      <SubpageHeader title="What comes with it" />
      {/* Which values are waiting: shown here, and customers still see the earlier ones. The notice carries no
          spacing of its own; it gets the Body's 8 / 24 here, and only when it draws. */}
      {pendingLine(pending) ? (
        <View style={{ paddingTop: 8, paddingHorizontal: SCREEN_GUTTER }}>
          <HeldFormNotice pending={pending} />
        </View>
      ) : null}
      <KeyboardAwareScrollView
        keyboardShouldPersistTaps="handled"
        enableOnAndroid
        // The bar is pinned under the scroll, so a focused field clears it too.
        extraScrollHeight={space.md + BAR_STRIP}
        showsVerticalScrollIndicator={false}
        // 2168:31577 Body: the section at (24, 8), 32 under it.
        contentContainerStyle={{ paddingHorizontal: SCREEN_GUTTER, paddingTop: 8, paddingBottom: 32 }}
      >
        <IncludedItemsSection categoryId={categoryId} items={items} onChange={setItems} hideTitle />
      </KeyboardAwareScrollView>
      <BottomBar primary={{ label: "Save", onPress: save, loading, disabled: !options }} />
    </NonScrollableContainer>
  );
}

/** The kit Bottom bar's strip (figma/00 2071:14467): 1 hairline + 16 + 52 + 16. */
const BAR_STRIP = 85;
