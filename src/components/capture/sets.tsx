import { Text } from "@/components/core";
import { CheckBox } from "@/components/core/checkbox";
import { IncludedRow, SetView, Tile, USED_UP_HEADING } from "@/lib/capture";
import { MIN_TOUCH_TARGET, darkColors, radius, space } from "@/lib/design-tokens";
import { useTheme } from "@/lib/theme";
import { toast } from "@/lib/toast";
import { Image } from "expo-image";
import React, { useState } from "react";
import { Linking, Modal, TouchableOpacity, View } from "react-native";
import { CameraIcon, CheckCircleIcon, VideoCameraIcon, XMarkIcon } from "react-native-heroicons/outline";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/**
 * The two looks of a set (ENG-434). Both draw no card: title SemiBold 14/20, a note 12/16 at 60%, the photos two to a
 * row 8 apart, each over its label (Regular 12/16 at 70%, 4 below), the column's blocks 8 apart.
 * - default, the customer's (06 2090:20802): columns 12 apart, photos 60 high r12, labels centred, the video a 42-high
 *   outlined row (video icon 20, SemiBold 12/16).
 * - `shop` (09 2094:23454, 2096:27556): columns 16 apart, photos 56 high r8, a photo not taken yet a white tile with a
 *   dashed 1pt `line` and no icon, the video a 16-high line (video icon 16, 6, Medium 12/16), and a column with no note keeps
 *   its 16pt line when the other has one, so the photos stay level.
 */
export type SetVariant = "shop";

const look = (variant?: SetVariant) =>
  variant === "shop" ? { columnGap: 16, tile: 56, tileRadius: 8 } : { columnGap: 12, tile: 60, tileRadius: radius.input };

/** One photo, large, over the screen: the way to look closely at a mark or a serial number. */
export function PhotoViewer({ tile, onClose }: { tile: Tile | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={Boolean(tile)} animationType="fade" transparent onRequestClose={onClose} statusBarTranslucent>
      {/* A photo is looked at on black in both themes. */}
      <View style={{ flex: 1, backgroundColor: darkColors.canvas }}>
        {tile?.uri ? (
          <Image source={{ uri: tile.uri, cacheKey: tile.uri.split("?")[0] }} style={{ flex: 1 }} contentFit="contain" accessibilityLabel={tile.label} />
        ) : null}
        <View
          style={{
            position: "absolute",
            top: insets.top + space.sm,
            left: space.md,
            right: space.md,
            flexDirection: "row",
            alignItems: "center",
            gap: space.md,
          }}
        >
          <Text fontSize="text-md" fontWeight="font-bold" style={{ flex: 1, color: darkColors.text }} numberOfLines={1}>
            {tile?.label ?? ""}
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Close the photo"
            onPress={onClose}
            style={{
              width: MIN_TOUCH_TARGET,
              height: MIN_TOUCH_TARGET,
              borderRadius: radius.full,
              backgroundColor: darkColors.surfaceRaised,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <XMarkIcon size={22} color={darkColors.text} />
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

function PhotoTile({ tile, onOpen, variant }: { tile: Tile; onOpen: (tile: Tile) => void; variant?: SetVariant }) {
  const { color } = useTheme();
  const { tile: height, tileRadius } = look(variant);
  const box = { height, borderRadius: tileRadius, overflow: "hidden" } as const;
  return (
    <TouchableOpacity
      accessibilityRole={tile.uri ? "imagebutton" : "image"}
      accessibilityLabel={tile.uri ? `${tile.label}. Open the photo` : `${tile.label}: not taken yet`}
      disabled={!tile.uri}
      activeOpacity={0.8}
      onPress={() => onOpen(tile)}
      style={{ flex: 1, gap: 4 }}
    >
      {tile.uri ? (
        // A record photo comes as a short-lived signed address, new on every answer (ENG-339):
        // cache it by the file, not the signature, or each 5 s poll downloads it again.
        <Image source={{ uri: tile.uri, cacheKey: tile.uri.split("?")[0] }} style={box} contentFit="cover" transition={150} accessible={false} />
      ) : variant === "shop" ? (
        // 2096:27377 / 27556 "Photo": white, 1pt `line` dashed [4, 3] (RN draws its own dash length).
        <View style={[box, { backgroundColor: color.surface, borderWidth: 1, borderColor: color.line, borderStyle: "dashed" }]} />
      ) : (
        <View style={[box, { backgroundColor: color.surfaceMuted, alignItems: "center", justifyContent: "center" }]}>
          <CameraIcon size={20} color={color.textDim} />
        </View>
      )}
      {/* No line limit: the tile is about 78 pt wide, so "Label or serial number" needs two lines, and a cut label hides which shot it is. */}
      <Text fontSize="text-xs" tone="body" style={variant === "shop" ? undefined : { textAlign: "center" }}>
        {tile.label}
      </Text>
    </TouchableOpacity>
  );
}

/** One person's set: its photos two to a row, and the video under them. `noteRow`: keep the note's line when it has none. */
function SetCard({
  title,
  view,
  note,
  variant,
  noteRow = false,
}: {
  title: string;
  view: SetView;
  note?: string | null;
  variant?: SetVariant;
  noteRow?: boolean;
}) {
  const { color } = useTheme();
  const [open, setOpen] = useState<Tile | null>(null);
  const { video } = view;
  const shop = variant === "shop";
  // No player in the app: the video plays from its address in the phone's browser.
  const play = () =>
    video?.url &&
    void Linking.openURL(video.url).catch(() => toast.error("The video could not be opened"));
  // Two to a row, each half the column less the 8 between: an odd last photo keeps its half.
  const rows: Tile[][] = [];
  for (let i = 0; i < view.shots.length; i += 2) rows.push(view.shots.slice(i, i + 2));
  return (
    <View style={{ flex: 1, gap: space.sm }}>
      <Text fontSize="text-sm" fontWeight="font-semibold" accessibilityRole="header">
        {title}
      </Text>
      {note ? (
        <Text fontSize="text-xs" tone="dim">
          {note}
        </Text>
      ) : noteRow ? (
        <View style={{ height: 16 }} />
      ) : null}
      {rows.map((row) => (
        <View key={row[0].key} style={{ flexDirection: "row", gap: space.sm }}>
          {row.map((tile) => (
            <PhotoTile key={tile.key} tile={tile} onOpen={setOpen} variant={variant} />
          ))}
          {row.length === 1 ? <View style={{ flex: 1 }} /> : null}
        </View>
      ))}
      {/* No video when the list asks for none (ENG-451). */}
      {video ? (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={video.url ? `${video.label}. Play` : video.taken ? `${video.label}: uploading` : `${video.label}: not recorded yet`}
          accessibilityState={{ disabled: !video.url }}
          disabled={!video.url}
          activeOpacity={0.8}
          onPress={play}
          // The shop's line is 16 high: its 44pt target is made up in hitSlop. The customer's row is 42, 1 short each side.
          hitSlop={shop ? { top: 14, bottom: 14 } : { top: 1, bottom: 1 }}
          style={
            shop
              ? { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6 }
              : {
                  minHeight: 42,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  borderRadius: radius.input,
                  borderWidth: 1,
                  borderColor: color.line,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: space.sm,
                }
          }
        >
          <VideoCameraIcon size={shop ? 16 : 20} color={video.taken ? color.text : color.textDim} />
          <Text fontSize="text-xs" fontWeight={shop ? "font-medium" : "font-semibold"} tone={video.taken ? "default" : "dim"}>
            {video.label}
          </Text>
        </TouchableOpacity>
      ) : null}
      <PhotoViewer tile={open} onClose={() => setOpen(null)} />
    </View>
  );
}

export interface SetColumn {
  title: string;
  view: SetView;
  /** Under the title, when the set is not all in: "Uploading", "Not in yet". */
  note?: string | null;
}

/** BK-18 and SH-10: two sets side by side, to compare with the item in front of you. */
export function TwoSets({ left, right, variant }: { left: SetColumn; right: SetColumn; variant?: SetVariant }) {
  const noteRow = variant === "shop" && Boolean(left.note || right.note);
  return (
    <View style={{ flexDirection: "row", gap: look(variant).columnGap, alignItems: "flex-start" }}>
      <SetCard {...left} variant={variant} noteRow={noteRow} />
      <SetCard {...right} variant={variant} noteRow={noteRow} />
    </View>
  );
}

/**
 * "What's included": each item with its tick, and a note where the other person left it unticked. The used-up items
 * (ENG-451, only ever given at the handover) follow under their own sub-heading, as on the capture's checklist.
 */
export function IncludedList({ rows, variant }: { rows: IncludedRow[]; variant?: SetVariant }) {
  if (rows.length === 0) return null;
  const kept = rows.filter((row) => !row.usedUp);
  const usedUp = rows.filter((row) => row.usedUp);
  const shop = variant === "shop";
  const List = shop ? ShopIncluded : IncludedTicks;
  return (
    // 06 2090:20935: the header and the rows 12 apart; the shop's keeps its 8.
    <View style={{ gap: shop ? space.sm : 12 }}>
      <Text role="sectionTitle" accessibilityRole="header">
        What's included
      </Text>
      {kept.length > 0 ? <List rows={kept} /> : null}
      {usedUp.length > 0 ? (
        <>
          <Text role="groupHeader" tone="default" accessibilityRole="header">
            {USED_UP_HEADING}
          </Text>
          <List rows={usedUp} />
        </>
      ) : null}
    </View>
  );
}

const rowLabel = (row: IncludedRow) => `${row.item}: ${row.ticked ? "ticked" : "not ticked"}${row.note ? `. ${row.note}` : ""}`;

/**
 * The shop's rows (09 2094:23133, 2096:26964): no card, 48 high (p12/0, gap 12) with a 1pt `line` between, a `success`
 * outline check-circle 20 for a ticked item (the layer is named "check", but its vector is the 15x15 circle at stroke 1.25), the item Medium 16/24 and the other person's note Medium 12/16 in `warning`, 2 under.
 * No frame draws an item this phone left unticked: it gets an empty 20 ring.
 */
function ShopIncluded({ rows }: { rows: IncludedRow[] }) {
  const { color } = useTheme();
  return (
    <View>
      {rows.map((row, index) => (
        <View
          key={row.item}
          accessible
          accessibilityLabel={rowLabel(row)}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            minHeight: 48,
            paddingVertical: 12,
            borderTopWidth: index === 0 ? 0 : 1,
            borderTopColor: color.line,
          }}
        >
          {row.ticked ? (
            <CheckCircleIcon size={20} color={color.success} />
          ) : (
            <View style={{ width: 20, height: 20, borderRadius: radius.full, borderWidth: 1.5, borderColor: color.inputLine }} />
          )}
          <View style={{ flex: 1, gap: 2 }}>
            <Text fontSize="text-md" fontWeight="font-medium">
              {row.item}
            </Text>
            {row.note ? (
              <Text fontSize="text-xs" fontWeight="font-medium" tone="warning">
                {row.note}
              </Text>
            ) : null}
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * The customer's rows (06 2090:20935): no card, 12 apart, each aligned to the top: the tick, 12, the item Regular 16/24
 * and the other person's note Medium 12/16 in `warning`, 2 under. The tick is the kit CheckBox at 24 (r6, brand fill,
 * white 16 check), its 44 target laid out as 24 by a −10 margin as `ring.tsx`'s LineTick does, and inert: the row is the
 * accessible element, and nothing here is pressed. An item this phone left unticked (no frame draws one) is the same box
 * unticked.
 */
function IncludedTicks({ rows }: { rows: IncludedRow[] }) {
  return (
    <View style={{ gap: 12 }}>
      {rows.map((row) => (
        <View key={row.item} accessible accessibilityLabel={rowLabel(row)} style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
          <View
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{ width: 44, height: 44, margin: -10, paddingLeft: 10 }}
          >
            <CheckBox size={24} checked={row.ticked} onPress={() => undefined} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text fontSize="text-md">{row.item}</Text>
            {row.note ? (
              <Text fontSize="text-xs" fontWeight="font-medium" tone="warning">
                {row.note}
              </Text>
            ) : null}
          </View>
        </View>
      ))}
    </View>
  );
}
