import { BottomBar, Text } from "@/components/core";
import { SCREEN_GUTTER, radius } from "@/lib/design-tokens";
import { useTheme } from "@/lib/theme";
import { ProductImage } from "@/lib/types";
import { ImageEditor } from "@tahsinz21366/expo-crop-image";
import { Image } from "expo-image";
import React, { useEffect, useRef, useState } from "react";
import { ScrollView, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { CheckIcon, InformationCircleIcon } from "react-native-heroicons/outline";

// Figma 2095:24280 / 2095:24328: content padded 8/24 with 24 between blocks; 159pt tiles 24 apart at radius 8, the
// chosen one with a 2pt brand edge, a 40% brand wash and a 32 white check disc; "Crop image", then a 342×200 crop box
// at radius 8 on the hairline, then the hint. 16 under the hint so the last of it clears the bar when scrolled.
const TILE_GAP = 24;
const TILE_RADIUS = 8;
const CROP_HEIGHT = 200;
const CHECK_DISC = 32;

/**
 * The crop tool's fixed aspect ratio. This is expo-crop-image configuration,
 * not a layout value, so it does not belong on the design-token layer.
 */
const COVER_CROP_ASPECT_RATIO = 1 / 1.09;

interface CoverImagePickerProps {
  /** The candidate images to choose a cover from — the set from the previous screen. */
  images: string[];
  /** Pre-fills the crop preview with the product's current cover (edit flow only). */
  initialCoverImage?: string;
  onSubmit: (coverImage: ProductImage) => void;
  submitLabel?: string;
  /**
   * Shows the Button's built-in spinner and — just as importantly — blocks a
   * second press while the network call it represents is in flight. The edit
   * screen used to swap its own label for a bare `ActivityIndicator` without
   * disabling the button, so a second tap during the upload could fire a
   * second `updateProductImages` call.
   */
  loading?: boolean;
  /** Dev only (design fixtures): scroll the content this far once it has laid out (2095:24328). */
  initialScrollY?: number;
}

/**
 * Cover-image picker for `edit-cover-image` (profile edit flow): the
 * horizontal image strip, the crop tool, the crop preview, and the submit
 * control. It was shared with the old create wizard's `choose-cover-image`,
 * removed in ENG-10 (the new flow sets the cover on the photo grid); the
 * notes below still describe why it takes the shape it does.
 *
 * The outer container and header stay with the screen
 * (`NonScrollableContainer` + `SubpageHeader`), and so does `onSubmit`, which
 * makes the network call. The kit `BottomBar` carries the home-indicator inset.
 */
export function CoverImagePicker({
  images,
  initialCoverImage,
  onSubmit,
  submitLabel = "Next",
  loading = false,
  initialScrollY,
}: CoverImagePickerProps) {
  const { color } = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const tileSize = Math.floor((windowWidth - 2 * SCREEN_GUTTER - TILE_GAP) / 2);
  // The previous screen can remove images from the selection (edit-product-images
  // lets the owner delete photos), but `initialCoverImage` is threaded through
  // route params from before that edit and isn't re-validated on the way in. If
  // it no longer names one of `images`, treating it as set would let the
  // customer submit an update pointing at a cover image that no longer exists
  // in the product's selection, without ever having picked one on this screen.
  const initialCoverIsValid = Boolean(
    initialCoverImage && images.includes(initialCoverImage)
  );
  const [selectedImage, setSelectedImage] = useState<string | null>(
    initialCoverIsValid ? initialCoverImage! : null
  );
  const [croppedImage, setCroppedImage] = useState<ProductImage | null>(
    initialCoverIsValid
      ? { image: initialCoverImage!, file_type: "image/jpeg" }
      : null
  );
  const scrollViewRef = useRef<ScrollView>(null);
  const seedScrolled = useRef(false);
  // Dev seed: scroll once the content is tall enough to reach initialScrollY (it is short until the crop box draws).
  const seedSizes = useRef({ view: 0, content: 0 });
  const trySeedScroll = () => {
    const { view, content } = seedSizes.current;
    if (!initialScrollY || seedScrolled.current || !view || content - view < initialScrollY) return;
    seedScrolled.current = true;
    scrollViewRef.current?.scrollTo({ y: initialScrollY, animated: false });
  };
  const [isEditing, setIsEditing] = useState(false);
  const editTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Guards the delayed `setIsEditing` below: without this, picking a second
  // thumbnail before the first's 1.5s timer fires queues a second timer, and
  // navigating away entirely (e.g. hitting the header's back arrow) fires
  // `setIsEditing` on a screen that's no longer mounted.
  useEffect(() => {
    return () => {
      if (editTimerRef.current) clearTimeout(editTimerRef.current);
    };
  }, []);

  const selectImage = (image: string) => {
    if (editTimerRef.current) clearTimeout(editTimerRef.current);
    setSelectedImage(image);
    editTimerRef.current = setTimeout(() => {
      setIsEditing(true); // Enable editing when an image is selected
    }, 1500);
  };

  const onCropComplete = (uri: string) => {
    setCroppedImage({
      image: uri,
      file_type: "image/jpeg",
    });
    setIsEditing(false); // Disable editing after cropping
    // The preview sits under the tiles, which can be several rows tall.
    setTimeout(() => scrollViewRef.current?.scrollToEnd({ animated: true }), 100);
  };

  const onEditingCancel = () => {
    setIsEditing(false);
    setSelectedImage(null);
  };

  const handleSubmit = () => {
    if (!croppedImage) return;
    onSubmit(croppedImage);
  };

  return (
    <>
      <ScrollView
        ref={scrollViewRef}
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: SCREEN_GUTTER,
          paddingTop: 8,
          paddingBottom: 16,
          gap: TILE_GAP,
        }}
        onLayout={(e) => {
          seedSizes.current.view = e.nativeEvent.layout.height;
          trySeedScroll();
        }}
        onContentSizeChange={(_, height) => {
          seedSizes.current.content = height;
          trySeedScroll();
        }}
      >
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: TILE_GAP }}>
          {images.map((image, index) => {
            const selected = selectedImage === image;
            return (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`Image ${index + 1} of ${images.length}${
                  selected ? ", selected as the cover" : ""
                }`}
                accessibilityHint={selected ? undefined : "Use as the cover image"}
                accessibilityState={{ selected }}
                key={index}
                onPress={() => selectImage(image)}
                style={{
                  width: tileSize,
                  height: tileSize,
                  borderRadius: TILE_RADIUS,
                  overflow: "hidden",
                }}
              >
                <Image
                  source={{ uri: image }}
                  contentFit="cover"
                  style={{ width: tileSize, height: tileSize }}
                />
                {selected ? (
                  <View
                    style={{
                      position: "absolute",
                      top: 0,
                      left: 0,
                      right: 0,
                      bottom: 0,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: color.brandVeil,
                      borderWidth: 2,
                      borderColor: color.brand,
                      borderRadius: TILE_RADIUS,
                    }}
                  >
                    {/* A solid disc with the tick in brand, not the knockout
                        glyph: over a light photo the wash leaves a knockout
                        tick invisible. */}
                    <View
                      style={{
                        width: CHECK_DISC,
                        height: CHECK_DISC,
                        borderRadius: radius.full,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: color.onBrand,
                      }}
                    >
                      <CheckIcon size={20} color={color.brand} />
                    </View>
                  </View>
                ) : null}
              </TouchableOpacity>
            );
          })}
        </View>

        {isEditing && selectedImage && (
          <ImageEditor
            isVisible={isEditing}
            imageUri={selectedImage}
            // @ts-ignore
            onCropComplete={onCropComplete}
            onEditingCancel={onEditingCancel}
            onEditingComplete={(selected) => {
              onCropComplete(selected.uri);
            }}
            fixedAspectRatio={COVER_CROP_ASPECT_RATIO}
          />
        )}

        <View style={{ gap: 16 }}>
          <Text fontSize="text-md" fontWeight="font-bold">
            Crop image
          </Text>
          <View
            style={{
              height: CROP_HEIGHT,
              borderRadius: TILE_RADIUS,
              borderWidth: 1,
              borderColor: color.line,
              backgroundColor: color.canvas,
              overflow: "hidden",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {croppedImage ? (
              <Image
                source={{ uri: croppedImage.image }}
                // The whole crop, not a slice of it: the crop is portrait and this
                // box is not, so `cover` hid the part the customer is approving.
                contentFit="contain"
                style={{ alignSelf: "stretch", flex: 1 }}
              />
            ) : (
              <Text fontSize="text-sm" tone="dim">
                Select an image to crop
              </Text>
            )}
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <InformationCircleIcon size={20} color={color.textDim} />
            <Text fontSize="text-sm" tone="dim" style={{ flexShrink: 1 }}>
              Drag image to crop to your liking
            </Text>
          </View>
        </View>
      </ScrollView>
      <BottomBar
        primary={{
          label: submitLabel,
          onPress: handleSubmit,
          disabled: !croppedImage,
          loading,
        }}
      />
    </>
  );
}
