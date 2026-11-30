import { NonScrollableContainer } from "@/components/core/non-scrollable-container";
import { SubpageHeader, Text } from "@/components/core";
import { TaxonomyList } from "@/components/post/taxonomy-list";
import { categoryDisplayName } from "@/lib/category-icons";
import { SCREEN_GUTTER } from "@/lib/design-tokens";
import { RouteProps, Subcategory, useTypedNavigation } from "@/lib/types";
import { useRoute } from "@react-navigation/native";
import React from "react";
import { View } from "react-native";

/**
 * Step two of the "Request an item" form: the same sub-category list the listing
 * wizard and the edit flow use, with the branch row above it that goes back to
 * the category.
 */
export default function UnavailabilitySubCatScreen() {
  const route = useRoute<RouteProps<"UnavailabilitySubCat">>();
  const navigation = useTypedNavigation();

  // Destructure the category and subcategories from route params
  const { category, subcategories } = route.params;

  const onPress = (subcategory: Subcategory) => {
    navigation.navigate("unavailabilityFormInputs", {
      category,
      subcategory: subcategory.title,
    });
  };

  return (
    <NonScrollableContainer>
      <View style={{ flex: 1 }}>
        <SubpageHeader title="Request an item" />
        <View style={{ paddingHorizontal: SCREEN_GUTTER, paddingVertical: 12 }}>
          {/* The frame's step title is Bold 16/24 (2097:32382, 32606), a step below the header's 18. */}
          <Text fontSize="text-md" fontWeight="font-bold" lineHeight={24}>
            Choose a SubCategory
          </Text>
        </View>

        <TaxonomyList
          items={subcategories}
          onSelect={onPress}
          variant="screen"
          contextLabel={categoryDisplayName(category)}
          onContextPress={() => navigation.goBack()}
          // 2097:32606 draws the sub-category rows without the parent's glyph (REVIEW b1-01).
          hideIcon
        />
      </View>
    </NonScrollableContainer>
  );
}
