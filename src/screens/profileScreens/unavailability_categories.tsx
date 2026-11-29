import { NonScrollableContainer } from "@/components/core/non-scrollable-container";
import { SubpageHeader, Text } from "@/components/core";
import { TaxonomyList } from "@/components/post/taxonomy-list";
import { useGlobalContext } from "@/context/global-context";
import { SCREEN_GUTTER } from "@/lib/design-tokens";
import { Category, useTypedNavigation } from "@/lib/types";
import React from "react";
import { View } from "react-native";

/**
 * Step one of the "Request an item" form. The same category list as the listing
 * wizard and the edit flow, so it inherits their row, glyph and header
 * measurements; this screen only owns where a tap goes.
 */
export default function UnavailabilityCategories() {
  const { categories } = useGlobalContext();
  const router = useTypedNavigation();

  const onPress = (cat: Category) => {
    router.navigate("UnavailabilitySubCat", {
      category: cat.title,
      subcategories: cat.subcategories,
    });
  };

  return (
    <NonScrollableContainer>
      <View style={{ flex: 1 }}>
        <SubpageHeader title="Request an item" />
        <View style={{ paddingHorizontal: SCREEN_GUTTER, paddingVertical: 12 }}>
          {/* The frame's step title is Bold 16/24 (2097:32382, 32606), a step below the header's 18. */}
          <Text fontSize="text-md" fontWeight="font-bold" lineHeight={24}>
            Choose a category
          </Text>
        </View>

        <TaxonomyList
          items={categories}
          onSelect={onPress}
          variant="screen"
          searchGlyph={24}
          preferRemoteIcon={false}
          // What choosing the row on the sub-category step does.
          onSearchSelect={(cat, sub) =>
            router.navigate("unavailabilityFormInputs", {
              category: cat.title,
              subcategory: sub.title,
            })
          }
        />
      </View>
    </NonScrollableContainer>
  );
}
