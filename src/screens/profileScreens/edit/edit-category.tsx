import { NonScrollableContainer } from "@/components/core/non-scrollable-container";
import { SubpageHeader } from "@/components/core";
import { TaxonomyList, taxonomyPathKey } from "@/components/post/taxonomy-list";
import { useSaveSubcategory } from "./edit-sub-categories";
import { useGlobalContext } from "@/context/global-context";
import { Category, RouteProps, useTypedNavigation } from "@/lib/types";
import { useRoute } from "@react-navigation/native";
import React from "react";
import { View } from "react-native";

/**
 * The parent half of the taxonomy, for a product that already exists. Choosing
 * a parent pushes the subcategory screen, which saves; choosing a search result
 * (already a sub-category) saves here, through the same PATCH.
 */
export default function EditCategory() {
  const { categories } = useGlobalContext();
  const navigation = useTypedNavigation();

  const route = useRoute<RouteProps<"EditCategory">>();
  const { name, categoryId, pending, liveItems } = route.params;
  // A search result is a sub-category, so choosing one saves here rather than
  // pushing the sub-category screen.
  const { save, saving } = useSaveSubcategory(name, categoryId, pending, liveItems);

  const onSelect = (cat: Category) => {
    navigation.navigate("EditSubCategories", {
      name,
      category: cat.title,
      subcategories: cat.subcategories,
      categoryId,
      pending,
      liveItems,
    });
  };

  return (
    <NonScrollableContainer>
      <View style={{ flex: 1 }}>
        <SubpageHeader title="Edit category" />

        {/* 2095:23112 Search: 8 above the field (TaxonomyList's screen variant owns the 8 below it). */}
        <View style={{ height: 8 }} />
        <TaxonomyList
          items={categories}
          onSelect={onSelect}
          variant="screen"
          // The icon column was reserved and left empty here, while the same
          // taxonomy carried photographs on Home and identical cubes in the
          // listing flow. One glyph family, everywhere.
          preferRemoteIcon={false}
          onSearchSelect={(cat, sub) =>
            save(cat.title, sub, taxonomyPathKey(cat.title, sub.title))
          }
          busyTitle={saving}
        />
      </View>
    </NonScrollableContainer>
  );
}
