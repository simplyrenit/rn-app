import { useCategoryChecklist } from "@/backend/list-flow/checklist";
import { Button, Text, TextField } from "@/components/core";
import { OptionRow } from "@/components/list-flow/option-row";
import {
  Change,
  ListingItems,
  MAX_ITEMS,
  MAX_ITEM_LENGTH,
  REFUSAL_TEXT,
  addItem,
  includedOf,
  itemsOf,
  picksFrom,
  removeItem,
  toggleIncluded,
  toggleUsedUp,
} from "@/lib/included-items";
import { density, space } from "@/lib/design-tokens";
import { tapFeedback } from "@/lib/haptics";
import { useTheme } from "@/lib/theme";
import { toast } from "@/lib/toast";
import React, { useState } from "react";
import { StyleProp, View, ViewStyle } from "react-native";
import { XMarkIcon } from "react-native-heroicons/outline";

/** A group's head (title, hint) 8 over its rows, no card (2168:31239). */
function Group({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: space.sm }}>
      <View style={{ gap: 2 }}>
        <Text role="groupHeader">{title}</Text>
        {hint ? <Text role="fieldHint">{hint}</Text> : null}
      </View>
      <View>{children}</View>
    </View>
  );
}

/** The frame's Add and Try again pad 16 (2168:31293, 2168:31474); the kit Button pads 20. */
const SMALL_BUTTON = { paddingHorizontal: 16 };

const fold = (text: string) => text.trim().toLowerCase();

/**
 * "What comes with it" (ENG-454): the sub-category's items in three groups, and a field for the shop's own. Controlled by
 * the listing's lists (`items`; null: the listing follows its category), and hands back the lists the shop's ticks make.
 * Never blocks the screen it sits on: without a category it draws nothing, and a failed read says so quietly.
 *
 * 2168:31080 (loaded) and 2168:31313 (read failed): the rows are the listing flow's OptionRow (square checkbox, as the
 * spec sheet's 2097:31093), with no card. Every tap keeps the old tick row's haptic, which OptionRow does not give.
 */
export function IncludedItemsSection({
  categoryId,
  items,
  onChange,
  hideTitle,
  listRetry,
  style,
}: {
  categoryId: number | null | undefined;
  items: Partial<ListingItems> | null | undefined;
  onChange: (items: ListingItems) => void;
  /** On a screen whose title already says it. */
  hideTitle?: boolean;
  /** A design fixture's: no retry, so a failed read shows its error at once. */
  listRetry?: false;
  style?: StyleProp<ViewStyle>;
}) {
  const { color } = useTheme();
  const { data: options, isLoading, isError, refetch } = useCategoryChecklist(
    categoryId,
    listRetry === false ? { retry: false } : undefined
  );
  const [text, setText] = useState("");
  const [note, setNote] = useState<string | null>(null);
  if (categoryId == null) return null;

  const header = (
    <View style={{ gap: 2 }}>
      {hideTitle ? null : (
        <Text role="fieldLabel" accessibilityRole="header">
          What comes with it
        </Text>
      )}
      <Text role="fieldHint">Ticked items are checked at handover and return.</Text>
    </View>
  );

  if (!options) {
    return (
      <View style={[{ gap: space.sm }, style]}>
        {header}
        {isLoading ? (
          <Text fontSize="text-sm" tone="dim">
            Loading the list…
          </Text>
        ) : isError ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
            <Text fontSize="text-sm" tone="dim" style={{ flex: 1 }}>
              We couldn't load the list.
            </Text>
            <Button variant="outline" size="compact" style={SMALL_BUTTON} onPress={() => void refetch()}>
              Try again
            </Button>
          </View>
        ) : null}
      </View>
    );
  }

  const picks = picksFrom(options, items);
  // A refused add is said under the field; a refused tick, which may be far from it, in a toast.
  const apply = (change: Change, typed = false) => {
    if (!change.ok) {
      if (typed) setNote(REFUSAL_TEXT[change.why]);
      else toast.error(REFUSAL_TEXT[change.why]);
      return false;
    }
    setNote(null);
    onChange(itemsOf(options, change.picks));
    return true;
  };
  const isTicked = (list: string[], item: string) => list.some((t) => fold(t) === fold(item));
  const tap = (change: () => Change) => () => {
    tapFeedback();
    apply(change());
  };
  const onAdd = () => {
    if (apply(addItem(options, picks, text), true)) setText("");
  };

  // A listing's own used-up item that the category does not offer still shows, ticked.
  const usedUpRows = [
    ...options.handover_only_items,
    ...picks.usedUp.filter((item) => !isTicked(options.handover_only_items, item)),
  ];
  const count = includedOf(options, picks).length;
  const comesWith = options.included_items.length + picks.custom.length;

  return (
    <View style={[{ gap: space.lg }, style]}>
      {header}
      {comesWith > 0 ? (
        <Group title="Comes with it">
          {options.included_items.map((item, index) => (
            <OptionRow
              key={item}
              multi
              last={index === comesWith - 1}
              label={item}
              selected={isTicked(picks.ticked, item)}
              onPress={tap(() => toggleIncluded(options, picks, item))}
            />
          ))}
          {/* The shop's own: a tap removes it, so it keeps its X (no frame draws one). */}
          {picks.custom.map((item, index) => (
            <OptionRow
              key={`custom:${item}`}
              multi
              last={options.included_items.length + index === comesWith - 1}
              label={item}
              selected
              accessibilityHint="Removes it"
              onPress={tap(() => removeItem(options, picks, item))}
              trailing={<XMarkIcon size={18} color={color.textDim} />}
            />
          ))}
        </Group>
      ) : null}
      {options.extra_items.length > 0 ? (
        <Group title="Sometimes included" hint="Tick what this one has.">
          {options.extra_items.map((item, index) => (
            <OptionRow
              key={item}
              multi
              last={index === options.extra_items.length - 1}
              label={item}
              selected={isTicked(picks.ticked, item)}
              onPress={tap(() => toggleIncluded(options, picks, item))}
            />
          ))}
        </Group>
      ) : null}
      {usedUpRows.length > 0 ? (
        <Group title="Used up during the rental" hint="Checked at handover, not asked back.">
          {usedUpRows.map((item, index) => (
            <OptionRow
              key={item}
              multi
              last={index === usedUpRows.length - 1}
              label={item}
              selected={isTicked(picks.usedUp, item)}
              onPress={tap(() => toggleUsedUp(options, picks, item))}
            />
          ))}
        </Group>
      ) : null}
      <View>
        <TextField
          label="Add an item"
          placeholder="e.g. 2 controllers"
          value={text}
          onChangeText={(v) => {
            setText(v);
            if (note) setNote(null);
          }}
          maxLength={MAX_ITEM_LENGTH}
          returnKeyType="done"
          onSubmitEditing={onAdd}
          error={note ?? undefined}
          hint={`${count} of ${MAX_ITEMS} items`}
        />
        {/* 8 under the field (2168:31286), which ends in the kit's own field gap. */}
        <View style={{ flexDirection: "row", marginTop: space.sm - density.fieldGap }}>
          <Button variant="outline" size="compact" style={SMALL_BUTTON} disabled={!text.trim()} onPress={onAdd}>
            Add
          </Button>
        </View>
      </View>
    </View>
  );
}
