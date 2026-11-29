import { BottomBar, SheetHeader, Text } from "@/components/core";
import CustomBottomSheetModal from "@/components/core/custom-bottom-sheet-modal";
import { NonScrollableContainer } from "@/components/core/non-scrollable-container";
import { SCREEN_GUTTER, ink, radius } from "@/lib/design-tokens";
import { useTheme } from "@/lib/theme";
import { ProductImage } from "@/lib/types";
import { toast } from "@/lib/toast";
import { BottomSheetModal } from "@gorhom/bottom-sheet";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, TouchableOpacity, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  CameraIcon,
  PhotoIcon,
  PlusIcon,
  XMarkIcon,
} from "react-native-heroicons/outline";

const MAX_IMAGES = 5;

/**
 * The empty state, measured off Figma `1:13650`: one dashed box on the 24pt
 * gutter, 160pt tall at the field radius, a plus centred in it, and 24pt of
 * air above it. No 2.1 frame draws it.
 */
const UPLOAD_BOX_HEIGHT = 160;
const UPLOAD_TOP_INSET = 24;
/**
 * The frame's plus draws 18.5pt wide. Heroicons' `PlusIcon` reaches that at
 * 28, not at the 24 this used — the glyph's own stroke is part of its width.
 */
const UPLOAD_GLYPH = 28;

// Figma 2095:24163: two columns of 162×169 photos 18 apart, rows 24 apart, 8 under the top bar. A photo's remove
// control is a 32 disc 5 in from its top-right corner.
const COLUMN_GAP = 18;
const ROW_GAP = 24;
const TILE_ASPECT = 162 / 169;
const REMOVE_DISC = 32;
const REMOVE_INSET = 5;
/** The disc's fill in the frame (#00000080), over a photo in either theme. */
const REMOVE_FILL = "rgba(0,0,0,0.5)";

// Figma 2095:24211: the sheet's title (73 with the grabber), two 169-high dashed tiles 16 apart padded 8/24/16,
// then 100 of empty space at the bottom (the home indicator's 34 inside it).
const SHEET_BODY = 21 + 52 + 193;
const SHEET_FOOT = 100;

/** Dev builds only (design fixtures, section 11): the add-photo sheet open (2095:24211). */
export type ProductImageGridDesign = { sheet?: "add-photo" };

interface ProductImageGridProps {
  /** Pre-populates the grid — the edit flow opens on the product's current images. */
  initialImages?: ProductImage[];
  /** The screen's own header. */
  header: React.ReactNode;
  /** Called with the final selection when the customer presses Next. */
  onSubmit: (images: ProductImage[]) => void;
  /** Dev only: a design fixture's seed. */
  design?: ProductImageGridDesign;
}

/**
 * Grid picker for `edit-product-images` (profile edit flow): the grid, the add
 * tile and the gallery/camera bottom sheet. What happens on submit stays with
 * the caller.
 */
export function ProductImageGrid({
  initialImages = [],
  header,
  onSubmit,
  design,
}: ProductImageGridProps) {
  const { color, isDark } = useTheme();
  const navigation = useNavigation();
  const [selectedImages, setSelectedImages] = useState<ProductImage[]>(initialImages);
  const { width: winW } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const tileWidth = (winW - 2 * SCREEN_GUTTER - COLUMN_GAP) / 2;

  const bottomSheetRef = useRef<BottomSheetModal>(null);

  // A seeded sheet opens once its modal has mounted (gorhom ignores an earlier present()), and closes when the next
  // fixture is pushed over this screen.
  useEffect(() => {
    if (design?.sheet !== "add-photo") return;
    const timer = setTimeout(() => navigation.isFocused() && bottomSheetRef.current?.present(), 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useFocusEffect(
    useCallback(() => {
      if (!design) return undefined;
      return () => bottomSheetRef.current?.dismiss();
    }, [design])
  );

  const handleSubmit = () => {
    if (selectedImages.length === 0) return;
    onSubmit(selectedImages);
  };

  const pickImageFromGallery = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      toast.error("Photo library access is needed to choose an image");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: false,
      quality: 1,
      allowsMultipleSelection: true,
      selectionLimit: MAX_IMAGES - selectedImages.length,
    });

    // ImagePicker types `assets` as possibly undefined even when `canceled` is
    // false, so it is guarded before `.length`.
    const assets = result.assets ?? [];
    if (!result.canceled && assets.length > 0) {
      const newImages = assets.map((asset) => ({
        image: asset.uri,
        file_type: asset.type || "image/jpeg",
      }));
      setSelectedImages((prevImages) =>
        [...prevImages, ...newImages].slice(0, MAX_IMAGES)
      );
    }
    bottomSheetRef.current?.close();
  };

  const takePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== "granted") {
      toast.error("Camera access is needed to take a photo");
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: false,
      quality: 1,
    });

    const assets = result.assets ?? [];
    if (!result.canceled && assets.length > 0) {
      setSelectedImages((prevImages) =>
        [
          ...prevImages,
          { image: assets[0].uri, file_type: assets[0].type || "image/jpeg" },
        ].slice(0, MAX_IMAGES)
      );
    }
    bottomSheetRef.current?.close();
  };

  const removeImage = (index: number) => {
    setSelectedImages((prevImages) => prevImages.filter((_, i) => i !== index));
  };

  const dashedTile = {
    borderStyle: "dashed" as const,
    borderColor: color.line,
    borderWidth: 1,
    borderRadius: radius.input,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  };

  const renderImageItem = (item: ProductImage, index: number) => (
    <View style={{ width: tileWidth, aspectRatio: TILE_ASPECT }}>
      <Image
        source={{ uri: item.image }}
        contentFit="cover"
        style={{ width: "100%", height: "100%", borderRadius: radius.input }}
      />
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Remove image"
        onPress={() => removeImage(index)}
        // 32 + 6 a side = the 44pt floor.
        hitSlop={6}
        style={{
          position: "absolute",
          top: REMOVE_INSET,
          right: REMOVE_INSET,
          width: REMOVE_DISC,
          height: REMOVE_DISC,
          borderRadius: radius.full,
          backgroundColor: REMOVE_FILL,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <XMarkIcon size={20} color={ink.onPhoto()} />
      </TouchableOpacity>
    </View>
  );

  const renderAddButton = (isFullWidth: boolean = false) => (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel="Add"
      onPress={() => bottomSheetRef.current?.present()}
      style={[
        dashedTile,
        isFullWidth
          ? { width: "100%", height: UPLOAD_BOX_HEIGHT }
          : { width: tileWidth, aspectRatio: TILE_ASPECT },
      ]}
    >
      <PlusIcon size={isFullWidth ? UPLOAD_GLYPH : 24} color={color.textDim} />
    </TouchableOpacity>
  );

  const sheetOption = (label: string, Icon: typeof PhotoIcon, onPress: () => void) => (
    <TouchableOpacity
      accessibilityRole="button"
      onPress={onPress}
      style={[dashedTile, { flex: 1, height: 169, gap: 12 }]}
    >
      <Icon size={24} color={color.textBody} />
      <Text fontSize="text-sm" fontWeight="font-medium" tone="body" style={{ textAlign: "center" }}>
        {label}
      </Text>
    </TouchableOpacity>
  );

  return (
    <NonScrollableContainer>
      {header}

      <View style={{ flex: 1 }}>
        {selectedImages.length === 0 ? (
          <View style={{ paddingHorizontal: SCREEN_GUTTER, paddingTop: UPLOAD_TOP_INSET }}>
            {renderAddButton(true)}
          </View>
        ) : (
          <FlatList
            data={[
              ...selectedImages,
              ...(selectedImages.length < MAX_IMAGES ? ["add_button"] : []),
            ]}
            renderItem={({ item, index }) =>
              item === "add_button"
                ? renderAddButton()
                : renderImageItem(item as ProductImage, index)
            }
            keyExtractor={(item, index) => index.toString()}
            numColumns={2}
            contentContainerStyle={{
              paddingHorizontal: SCREEN_GUTTER,
              paddingTop: 8,
              paddingBottom: ROW_GAP,
              gap: ROW_GAP,
            }}
            columnWrapperStyle={{ gap: COLUMN_GAP }}
          />
        )}
      </View>

      <BottomBar
        primary={{
          label: "Next",
          onPress: handleSubmit,
          disabled: selectedImages.length === 0,
        }}
      />

      <CustomBottomSheetModal
        snapPoints={[SHEET_BODY + Math.max(insets.bottom, SHEET_FOOT)]}
        ref={bottomSheetRef}
        isDark={isDark}
      >
        <SheetHeader title="Add a photo" grabber={false} />
        <View
          style={{
            flexDirection: "row",
            gap: 16,
            paddingTop: 8,
            paddingBottom: 16,
            paddingHorizontal: SCREEN_GUTTER,
          }}
        >
          {sheetOption("Choose from gallery", PhotoIcon, pickImageFromGallery)}
          {sheetOption("Take a photo", CameraIcon, takePhoto)}
        </View>
      </CustomBottomSheetModal>
    </NonScrollableContainer>
  );
}
