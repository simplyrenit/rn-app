import { discardFiles } from "@/backend/capture-jobs";
import { uploadCaptureFile } from "@/backend/captures";
import { takePhoto } from "@/components/capture/camera";
import { CameraOffNotice } from "@/components/capture/camera-off";
import { Text } from "@/components/core";
import { MAX_EVIDENCE_PHOTOS, uploadKeeping } from "@/lib/evidence";
import { pluralize } from "@/lib/pluralize";
import { radius, space } from "@/lib/design-tokens";
import { useTheme } from "@/lib/theme";
import { Image } from "expo-image";
import React, { useRef, useState } from "react";
import { TouchableOpacity, View } from "react-native";
import { CameraIcon, PlusIcon, XMarkIcon } from "react-native-heroicons/outline";

// `grid` (06 2090:21143 "Photo row (camera only)"): 78 tiles r12, 10 apart both ways, and the add button as one more
// 78 tile in the grid, dashed 4/4 in brandPanelLine with a camera 20 over 12/16 SemiBold words 70 wide. 07 2089:25743
// and 09 2097:28524 draw the other look (56/72 tiles, a full-width add row), which stays the default.
const GRID_TILE = 78;
// The full-width add row every other frame draws (07 "Take photo (dashed)", 09 "Photo button · Add another photo"):
// 52 high, a dashed 1pt `line` edge, plus 18, 8, SemiBold 16/24 in brand (ENG-432).
const ADD_ROW_HEIGHT = 52;
const GRID_GAP = 10;
// `r5` (09 2095:23918 / 23805, 2097:28524 / 28706 "Photos" + "Photo button"): 72 r8 thumbs 8 apart, the add row 12
// under them, 52 high r12, dashed 1pt brandPanelLine (the frames' dash [6, 4]; RN draws its own), p0/16, plus 18, 8,
// SemiBold 14/20 in brand.
const R5_THUMB = 72;

/** A photo for a report: on this phone (`uri`), and on the bucket once it is up (`url`). */
export interface EvidencePhoto {
  uri: string;
  url: string | null;
  /** Taken for the capture a moment ago: it stays attached and cannot be removed here. */
  fixed?: boolean;
}

/**
 * Clears the photos taken for a report from the phone: after it is sent, and when
 * one is removed or replaced. A photo that belongs to a capture (`fixed`) is the
 * capture queue's to keep and clear.
 */
export function discardEvidence(photos: EvidencePhoto[]): void {
  void discardFiles(photos.filter((photo) => !photo.fixed && photo.uri.startsWith("file:")).map((photo) => photo.uri));
}

/** Puts every photo that is not up yet on the bucket and returns all the addresses, in order. */
export async function uploadEvidence(photos: EvidencePhoto[], what: string): Promise<string[]> {
  const urls: string[] = [];
  for (const photo of photos) urls.push(photo.url ?? (await uploadCaptureFile(photo.uri, "photo", what)).url);
  return urls;
}

/**
 * Puts every photo that is not up yet on the bucket, one at a time, going on past a
 * failure: the photos that went up keep their address in the list it returns, and
 * only the others are tried at the next press (a report's photos are never lost to
 * one bad upload).
 */
export const uploadPhotos = (photos: EvidencePhoto[], what: string) =>
  uploadKeeping(photos, async (uri) => (await uploadCaptureFile(uri, "photo", what)).url);

/**
 * The photos of a report, and the button that takes another. Camera only, as for
 * the capture: a report rests on what is in front of the person now.
 */
export function PhotoRow({
  photos,
  onChange,
  addLabel,
  disabled = false,
  max = MAX_EVIDENCE_PHOTOS,
  courier = false,
  layout = "row",
}: {
  photos: EvidencePhoto[];
  onChange: (photos: EvidencePhoto[]) => void;
  /** "Take a photo", "Add another photo". */
  addLabel: string;
  disabled?: boolean;
  /** The most photos the form takes; the server refuses more. */
  max?: number;
  /** B1: the customer's report on a courier booking: the photo keeps no place in it (`CameraOptions`). */
  courier?: boolean;
  /**
   * `grid`: the refuse-at-door look (06 2090:21117), the add button a tile among the photos. `r5`: the 09 (owner/shop)
   * look (2095:23918). Default `row`.
   */
  layout?: "row" | "grid" | "r5";
}) {
  const { color } = useTheme();
  const opening = useRef(false);
  const [launching, setLaunching] = useState(false);

  const add = async () => {
    if (opening.current) return;
    opening.current = true;
    setLaunching(true);
    try {
      const uri = await takePhoto({ courier });
      if (uri) onChange([...photos, { uri, url: null }]);
    } finally {
      opening.current = false;
      setLaunching(false);
    }
  };

  const grid = layout === "grid";
  const r5 = layout === "r5";
  const full = photos.length >= max;
  const tile = grid ? GRID_TILE : r5 ? R5_THUMB : 56;

  const addButton = (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={addLabel}
      accessibilityState={{ disabled: disabled || launching }}
      disabled={disabled || launching}
      activeOpacity={0.7}
      onPress={() => void add()}
      style={
        grid
          ? {
              width: GRID_TILE,
              height: GRID_TILE,
              borderRadius: radius.button,
              borderWidth: 1,
              borderStyle: "dashed",
              borderColor: color.brandPanelLine,
              alignItems: "center",
              justifyContent: "center",
              gap: 4,
              opacity: disabled ? 0.5 : 1,
            }
          : {
              minHeight: ADD_ROW_HEIGHT,
              borderRadius: radius.button,
              borderWidth: 1,
              borderStyle: "dashed",
              borderColor: r5 ? color.brandPanelLine : color.line,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: space.sm,
              paddingHorizontal: r5 ? 16 : undefined,
              opacity: disabled ? 0.5 : 1,
            }
      }
    >
      {grid ? (
        <>
          <CameraIcon size={20} color={color.brandText} strokeWidth={1.5} />
          <Text fontSize="text-xs" fontWeight="font-semibold" tone="brand" style={{ width: 70, textAlign: "center" }}>
            {addLabel}
          </Text>
        </>
      ) : (
        <>
          <PlusIcon size={18} color={color.brandText} />
          <Text fontSize={r5 ? "text-sm" : "text-md"} lineHeight={r5 ? 20 : 24} fontWeight="font-semibold" tone="brand">
            {addLabel}
          </Text>
        </>
      )}
    </TouchableOpacity>
  );

  return (
    <View style={{ gap: r5 ? 12 : space.sm }}>
      {/* 07 2089:25858: the add row sits 12 under the notice (8 under the photos, 25743), so the notice adds the 4; `r5`'s
          gap is the 12 already. */}
      <CameraOffNotice style={{ marginBottom: r5 ? 0 : 4 }}>
        Camera access is off for Renit, so a photo can't be taken. Allow it in Settings.
      </CameraOffNotice>
      {photos.length > 0 || (grid && !full) ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: grid ? GRID_GAP : space.sm }}>
          {photos.map((photo, index) => (
            <View key={photo.uri}>
              <Image
                source={{ uri: photo.uri }}
                style={{ width: tile, height: tile, borderRadius: r5 ? 8 : radius.input }}
                contentFit="cover"
                accessibilityLabel={`Photo ${index + 1}`}
              />
              {photo.fixed || disabled ? null : (
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={`Remove photo ${index + 1}`}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  onPress={() => {
                    discardEvidence([photo]);
                    onChange(photos.filter((p) => p.uri !== photo.uri));
                  }}
                  style={{
                    position: "absolute",
                    top: -6,
                    right: -6,
                    width: 22,
                    height: 22,
                    borderRadius: radius.full,
                    backgroundColor: color.text,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <XMarkIcon size={14} color={color.canvas} />
                </TouchableOpacity>
              )}
            </View>
          ))}
          {grid && !full ? addButton : null}
        </View>
      ) : null}
      {full ? (
        <Text fontSize="text-sm" tone="body">
          {`That is the most: ${pluralize(max, "photo")}.`}
        </Text>
      ) : grid ? null : (
        addButton
      )}
    </View>
  );
}
