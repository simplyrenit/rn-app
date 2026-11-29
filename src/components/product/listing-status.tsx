import { Text } from "@/components/core";
import { Notice } from "@/components/booking/parts";
import { StatusPill, StatusTone } from "@/components/core/status-pill";
import { PIN_WAITS, PendingEdit, changedSinceSentBack, flagLine, pendingLine, waitsForStaff } from "@/lib/listing-edit";
import {
  FlagReason,
  ListingStatus,
  STATUS_COPY,
  waitsText,
  listingPrompts,
  statusDetail,
} from "@/lib/listing-status";
import React from "react";
import { View } from "react-native";

export function listingStatusLabel(status: ListingStatus) {
  return STATUS_COPY[status].label;
}

interface PillProps {
  status: ListingStatus;
  /** A flagged listing's reasons, as the check gave them. */
  reasons?: FlagReason[] | null;
  /** Adds the one-line explanation beside the pill. */
  withDetail?: boolean;
  /** What the listing waits for, in the server's sentence (T-45): said under the pill, and in the detail line, instead of "usually takes seconds". */
  waitsText?: string | null;
}

/**
 * Each status's kit Status pill tone. The kit has no brand tone, so nothing here
 * is purple.
 */
const LISTING_STATUS_TONE: Record<ListingStatus, StatusTone> = {
  draft: "neutral",
  checking: "info",
  live: "success",
  paused: "warning",
  flagged: "danger",
  archived: "neutral",
};

/**
 * The line said under a status pill: why a listing is flagged (or will be looked at again), or what a checking or draft
 * one waits for. Null when there is nothing to say. Exported for the screens that place it themselves: My products
 * (2093:22122, 4 under the pill, no line cap) and Edit product (2094:23693, full width under the summary).
 */
export function listingStatusReason(
  status: ListingStatus,
  reasons?: FlagReason[] | null,
  waits?: string | null
): string | null {
  const flagged = status === "flagged" || (status === "checking" && changedSinceSentBack(reasons)) ? flagLine(reasons) : null;
  // A listing waiting for Renit's first look or fill says what for (T-45); a reason, when there is one, comes first.
  return flagged ?? (status === "checking" || status === "draft" ? waitsText(waits) : null);
}

/**
 * One status treatment for all six, on the shelf and on the listing's own page.
 * Draft and Archived are neutral, Checking is informational, Live is good news,
 * Paused asks for attention and Flagged is the one that needs action.
 *
 * Flagged says why, as the frame does ("Flagged · price"): under the pill on
 * the narrow shelf tile, in the detail line where there is room for one.
 */
export function ListingStatusPill({ status, reasons, withDetail = false, waitsText: waits }: PillProps) {
  const reason = listingStatusReason(status, reasons, waits);

  // `flex-start`, as this pill always sat: in the column below it would
  // otherwise stretch to the tile's width instead of hugging its label.
  const pill = (
    <StatusPill label={STATUS_COPY[status].label} tone={LISTING_STATUS_TONE[status]} style={{ alignSelf: "flex-start" }} />
  );

  if (withDetail) {
    return (
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        {pill}
        <Text fontSize="text-sm" tone="body" numberOfLines={2} style={{ flex: 1 }}>
          {statusDetail(status, reasons, waits)}
        </Text>
      </View>
    );
  }

  return (
    <View style={{ gap: 2 }}>
      {pill}
      {reason ? (
        <Text fontSize="text-xs" tone="body" numberOfLines={2}>
          {reason}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * What the owner still has to do on a listing: "Confirm your price" on a moved
 * one, "Add its worth" on one with none (ENG-155), "Needs photos" on a draft without one. Draws nothing when there is none.
 * SemiBold 12/16 warning, 2 apart (2093:22300 `Prompts`).
 */
export function ListingPrompts({ product }: { product: Parameters<typeof listingPrompts>[0] }) {
  const prompts = listingPrompts(product);
  if (prompts.length === 0) return null;
  return (
    <View style={{ gap: 2 }}>
      {prompts.map((prompt) => (
        <Text key={prompt} fontSize="text-xs" fontWeight="font-semibold" tone="warning">
          {prompt}
        </Text>
      ))}
    </View>
  );
}

/**
 * A change that waits over the version customers still see (decision T-34): which fields, and why. Draws nothing when
 * no change waits. `compact` is the shelf tile's 12/16 warning text (2093:22122 `Held change`); otherwise the kit
 * warning Notice with a title (2094:23609 `Held change`).
 */
export function HeldChange({ pending, compact = false }: { pending: PendingEdit | null | undefined; compact?: boolean }) {
  const line = pendingLine(pending);
  if (!pending || !line) return null;
  if (compact) {
    return (
      <Text fontSize="text-xs" tone="warning" numberOfLines={3}>
        {line}
      </Text>
    );
  }
  return (
    <View accessible accessibilityLabel={`A change is waiting. ${line}`}>
      <Notice
        tone="warning"
        title={
          pending.state === "checking"
            ? "Your change is being checked"
            : waitsForStaff(pending)
              ? "Renit's staff will look at your change"
              : "A change of yours is on hold"
        }
      >
        {line}
      </Notice>
    </View>
  );
}

/**
 * Over a form that is filled with a listing: the values of a waiting change are the ones in the boxes (the server compares a
 * save with them), so the owner is told which, and that customers still see the earlier ones. Nothing when none waits.
 * The kit warning Notice (2096:25867); it carries no outer spacing, so each form places it.
 */
export function HeldFormNotice({ pending }: { pending: PendingEdit | null | undefined }) {
  const line = pendingLine(pending);
  if (!pending || !line) return null;
  return (
    <View accessible accessibilityLabel={`Some of these values are waiting. ${line}`}>
      <Notice tone="warning" title="Some of these values are waiting">
        {`${line}${pending.fields.includes("coordinates") ? ` ${PIN_WAITS}` : ""} The boxes show the waiting values. Leave them as they are to keep the change waiting, or change them to try again.`}
      </Notice>
    </View>
  );
}
