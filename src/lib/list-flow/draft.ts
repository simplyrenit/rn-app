import { ADDRESS_TYPES } from "@/lib/addresses";
import type { ListingItems } from "@/lib/included-items";
import { derivedRate, toPlans } from "@/lib/plans";
import { computeDepositDefault } from "./deposit";
import { parseQuantity, parseWorth, suggestedWorth } from "./stock";
import {
  AI_FIELDS,
  AiFieldName,
  CONDITIONS,
  CategoryValue,
  Condition,
  DepositRule,
  DraftFields,
  FieldEvent,
  FieldName,
  FieldSource,
  FieldValues,
  ListingDraft,
  ListingWarning,
  PhotoItem,
  SpecValue,
  WarningEvent,
  WarningType,
  WireSpec,
} from "./types";
import {
  EMPTY_SPECS,
  hasSpecValue,
  hydrateSpecs,
  mergeOwnerSpecs,
  ownerSpecs,
  requestedSpecs,
  specsFromResponse,
  withoutStaleSpecs,
} from "./specs";

export const MAX_PHOTOS = 5;
export const MAX_RUNS_PER_ATTEMPT = 3;
export const DRAFT_STORAGE_KEY = "listing-draft-v1";
export const DRAFT_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

const FIELD_NAMES: FieldName[] = [
  "category",
  "title",
  "brand_name",
  "model_name",
  "condition",
  "description",
  "usage_description",
  "plans",
  "security_deposit",
  "location",
  "quantity",
  "worth",
];

/** One unit, unless the owner says more (API-CONTRACT: `quantity` defaults to 1). */
export const DEFAULT_QUANTITY = "1";

function emptyFields(): DraftFields {
  const fields = {} as Record<FieldName, { value: string | null; source: FieldSource }>;
  for (const name of FIELD_NAMES) fields[name] = { value: null, source: "empty" };
  // The default is the owner's answer unless they change it, as the deposit's is.
  fields.quantity = { value: DEFAULT_QUANTITY, source: "user" };
  return fields as unknown as DraftFields;
}

export function createDraft(attemptId: string, now: number): ListingDraft {
  return {
    attemptId,
    startedAt: now,
    photos: [],
    coverIndex: 0,
    fields: emptyFields(),
    conditionProposal: null,
    conditionConfirmed: false,
    depositTouched: false,
    depositRule: null,
    warnings: [],
    dismissedWarnings: [],
    extractionRuns: 0,
    lastRunPhotoIds: null,
    reviewNote: null,
    specs: EMPTY_SPECS,
  };
}

// ---- Source transitions -----------------------------------------------------

/** An AI value may land only on a field the owner has not touched (§7.2). */
export function aiMayWrite(source: FieldSource) {
  return source === "empty" || source === "ai";
}

/** What an owner edit turns a field's source into. */
export function editedSource(source: FieldSource): FieldSource {
  if (source === "ai") return "ai_edited";
  if (source === "empty") return "user";
  return source;
}

// ---- AI value validation -----------------------------------------------------

function isAiField(field: string): field is AiFieldName {
  return (AI_FIELDS as readonly string[]).includes(field);
}

function isCondition(value: unknown): value is Condition {
  return typeof value === "string" && (CONDITIONS as string[]).includes(value);
}

/**
 * The server validates before it sends (§4.4); this only guards the draft's
 * types, so a malformed event can never put an object into a text field.
 */
function coerceAiValue(field: AiFieldName, value: unknown) {
  if (field === "category") {
    const v = value as Partial<CategoryValue> | null;
    if (v && typeof v.parent === "string" && typeof v.title === "string" && v.parent && v.title) {
      // The extraction now names the sub-category by `id` as well (and `slug`, which
      // nothing here reads): kept, so the specs and the create call need no match by
      // title. An answer without it (an older server) still gives the two titles (P3-8).
      const id = typeof v.id === "number" && Number.isInteger(v.id) && v.id > 0 ? v.id : null;
      return id === null ? { parent: v.parent, title: v.title } : { id, parent: v.parent, title: v.title };
    }
    return null;
  }
  if (field === "condition") {
    const lowered = typeof value === "string" ? value.toLowerCase() : value;
    return isCondition(lowered) ? lowered : null;
  }
  if (typeof value === "string" && value.trim()) return value.trim();
  return null;
}

/** ENG-468: a blank category's guesses, each shaped like the category value, at most 3. */
function suggestionsFrom(raw: unknown): CategoryValue[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((s) => coerceAiValue("category", s) as CategoryValue | null)
    .filter((s): s is CategoryValue => s !== null)
    .slice(0, 3);
}

// ---- Warnings ---------------------------------------------------------------

const KNOWN_WARNINGS: WarningType[] = [
  "unreadable",
  "stock_photo",
  "screenshot",
  "not_an_item",
  "duplicate",
];

export function warningKey(w: Pick<ListingWarning, "type" | "photo">) {
  return `${w.type}:${w.photo ?? 0}`;
}

// ---- Actions ----------------------------------------------------------------

export type DraftAction =
  | { type: "reset"; draft: ListingDraft | null }
  | { type: "addPhoto"; photo: PhotoItem }
  | { type: "updatePhoto"; id: string; patch: Partial<PhotoItem> }
  | { type: "replacePhoto"; index: number; photo: PhotoItem }
  | { type: "removePhoto"; id: string }
  | { type: "setCover"; id: string }
  | { type: "runStarted" }
  | {
      type: "serverRunCounted";
      /** The run was started on a changed photo set: drop the old AI values now. */
      clearStaleAi?: boolean;
      /** Ids of the photos the run was given; the rest are still unread. */
      sentPhotoIds?: string[];
    }
  | { type: "runsExhausted" }
  | { type: "mergeAi"; event: FieldEvent }
  | { type: "addWarning"; warning: WarningEvent }
  | { type: "dismissWarning"; warning: Pick<ListingWarning, "type" | "photo"> }
  | { type: "editField"; field: Exclude<FieldName, "condition">; value: unknown }
  | { type: "confirmCondition"; value: Condition }
  /** The owner agrees with the suggested worth, unchanged: it becomes theirs. */
  | { type: "confirmWorth" }
  | { type: "setNotDelivered"; value: boolean }
  | { type: "prefillLocation"; value: FieldValues["location"] }
  | { type: "setDepositRule"; rule: DepositRule | null }
  | { type: "setReviewNote"; note: ListingDraft["reviewNote"] }
  | { type: "specsRequested"; categoryId: number; requestId: string }
  | { type: "specsLoaded"; requestId: string; specs: WireSpec[] }
  | { type: "specsUnavailable"; requestId: string }
  | { type: "setSpec"; key: string; value: SpecValue | null }
  /** `null` clears it: the "Save this address" checkbox unticked. */
  | { type: "setSaveAddressAs"; value: NonNullable<ListingDraft["saveAddressAs"]> | null }
  /** ENG-454: the listing's own lists, or null to follow the category's. */
  | { type: "setItems"; value: ListingItems | null };

/** Recompute the deposit default while the owner has not overridden it. */
function withDerivedDeposit(draft: ListingDraft): ListingDraft {
  if (draft.depositTouched) return draft;
  const deposit = computeDepositDefault(
    derivedRate(toPlans(draft.fields.plans.value)),
    draft.depositRule ?? undefined,
    parseWorth(draft.fields.worth.value)
  );
  const current = draft.fields.security_deposit;
  const next =
    deposit === null
      ? { value: null, source: "empty" as FieldSource }
      : // The default is derived from the owner's own rate, not from the model,
        // so it is reported as the owner's value (§5.2's example sends "user").
        { value: String(deposit), source: "user" as FieldSource };
  if (current.value === next.value && current.source === next.source) return draft;
  return { ...draft, fields: { ...draft.fields, security_deposit: next } };
}

/**
 * The model's guess at what the item is worth (ENG-154). It lands only on a field
 * the owner has not touched, stays "ai" until they confirm or change it, and is
 * never shown as the model's: Review treats an "ai" worth as "still to confirm".
 */
function mergeWorth(draft: ListingDraft, event: FieldEvent): ListingDraft {
  if (event.status !== "filled") return draft;
  const value = suggestedWorth(event.value);
  const current = draft.fields.worth;
  if (value === null || !aiMayWrite(current.source)) return draft;
  return {
    ...draft,
    fields: {
      ...draft.fields,
      worth: { value, source: "ai", confidence: event.confidence, evidence: event.evidence },
    },
  };
}

function mergeAi(draft: ListingDraft, event: FieldEvent): ListingDraft {
  if (event.field === "worth") return mergeWorth(draft, event);
  if (!isAiField(event.field)) return draft;
  const field = event.field;
  const current = draft.fields[field];

  if (event.status === "blank") {
    // Only an untouched, still-empty field takes the evidence: it is what the
    // hint under the field reads from. A blank never clears an earlier value.
    if (current.source !== "empty" || current.value !== null) return draft;
    return {
      ...draft,
      ...(field === "category" ? { categorySuggestions: suggestionsFrom(event.suggestions) } : null),
      fields: {
        ...draft.fields,
        [field]: {
          ...current,
          confidence: event.confidence,
          evidence: event.evidence,
        },
      },
    };
  }

  const value = coerceAiValue(field, event.value);
  if (value === null) return draft;

  if (field === "condition") {
    // A proposal, never a confirmation — and a later run cannot overturn a
    // condition the owner has already tapped.
    if (draft.conditionConfirmed || !aiMayWrite(current.source)) return draft;
    return {
      ...draft,
      conditionProposal: value as Condition,
      fields: {
        ...draft.fields,
        condition: {
          value: value as Condition,
          source: "ai",
          confidence: event.confidence,
          evidence: event.evidence,
        },
      },
    };
  }

  if (!aiMayWrite(current.source)) return draft;
  return {
    ...draft,
    fields: {
      ...draft.fields,
      [field]: {
        value,
        source: "ai",
        confidence: event.confidence,
        evidence: event.evidence,
      },
    },
  };
}

/**
 * Drop the untouched AI values once the server accepts a run on a changed
 * photo set.
 *
 * They describe photos that may no longer be in the listing, and because a
 * blank never clears an earlier value (see `mergeAi`), a new run that can't
 * read the brand would otherwise leave the old photo's brand standing, still
 * marked "ai", on a different item. Anything the owner typed, edited or
 * confirmed stays. Same-photo re-runs (a category hint) keep today's values.
 */
function withoutStaleAi(draft: ListingDraft): ListingDraft {
  const fields = { ...draft.fields } as Record<FieldName, { value: unknown; source: FieldSource }>;
  let changed = false;
  for (const name of AI_FIELDS) {
    if (name === "condition" && draft.conditionConfirmed) continue;
    if (fields[name].source !== "ai") continue;
    fields[name] = { value: null, source: "empty" };
    changed = true;
  }
  // A worth suggested from the old photos goes the same way: still the model's
  // (never confirmed or edited), so it describes photos that may be gone.
  if (draft.fields.worth.source === "ai") {
    fields.worth = { value: null, source: "empty" };
    changed = true;
  }
  // The old photos' guess goes too, unless the owner confirmed exactly it —
  // otherwise "AI's guess" would keep pointing at a condition read off photos
  // that are gone.
  const keepProposal =
    draft.conditionConfirmed && draft.fields.condition.value === draft.conditionProposal;
  const conditionProposal = keepProposal ? draft.conditionProposal : null;
  // Specs read off the old photos go the same way (ENG-34), and are asked for
  // again once the new run names the category.
  const specs = withoutStaleSpecs(draft.specs);
  // So do the category guesses read off them (ENG-468).
  const guesses = draft.categorySuggestions?.length ? [] : draft.categorySuggestions;
  if (
    !changed &&
    conditionProposal === draft.conditionProposal &&
    specs === draft.specs &&
    guesses === draft.categorySuggestions
  )
    return draft;
  return {
    ...draft,
    fields: fields as unknown as DraftFields,
    conditionProposal,
    specs,
    categorySuggestions: guesses,
  };
}

/** Same parent and title; `id` is ignored because only the picker supplies it. */
function sameCategory(a: unknown, b: unknown) {
  const x = a as CategoryValue | null;
  const y = b as CategoryValue | null;
  return Boolean(x && y && x.parent === y.parent && x.title === y.title);
}

function isBlankValue(value: unknown) {
  return value === null || value === undefined || (typeof value === "string" && value === "");
}

function editField(
  draft: ListingDraft,
  field: Exclude<FieldName, "condition">,
  value: unknown
): ListingDraft {
  const current = draft.fields[field] as { value: unknown; source: FieldSource };
  const nextValue = isBlankValue(value) ? null : value;
  if (JSON.stringify(current.value) === JSON.stringify(nextValue)) return draft;

  // The AI proposes titles only; the sheet adds the id. Picking the category
  // the AI proposed is a confirmation, not an edit: keep the source (so a
  // changed-photos run still clears it) and just take the id.
  if (field === "category" && sameCategory(current.value, nextValue)) {
    return {
      ...draft,
      fields: { ...draft.fields, category: { ...draft.fields.category, value: nextValue as CategoryValue } },
    };
  }

  // Clearing keeps the edited source, so a later run cannot refill the field.
  const next = {
    ...draft,
    fields: {
      ...draft.fields,
      [field]: { ...current, value: nextValue, source: editedSource(current.source) },
    },
  } as ListingDraft;

  // Specs belong to one sub-category: another one's would be wrong answers to
  // different questions, and the owner was warned before choosing. Choosing
  // the one they are for again — after a changed-photos run cleared the
  // model's category — keeps them, and with them the owner's answers.
  if (field === "category" && (nextValue as CategoryValue | null)?.id !== draft.specs.categoryId) {
    return { ...next, specs: EMPTY_SPECS };
  }

  if (field === "security_deposit") return { ...next, depositTouched: true };
  if (field === "plans") return withDerivedDeposit(next);
  return next;
}

function keyPhoto(key: string) {
  return Number(key.split(":")[1] ?? 0);
}

function renumberDismissedAfterRemoval(keys: string[], removed: number) {
  return keys
    .filter((k) => keyPhoto(k) !== removed)
    .map((k) => {
      const photo = keyPhoto(k);
      return photo > removed ? `${k.split(":")[0]}:${photo - 1}` : k;
    });
}

function renumberWarningsAfterRemoval(warnings: ListingWarning[], removed: number) {
  return warnings
    .filter((w) => w.photo !== removed)
    .map((w) => (w.photo && w.photo > removed ? { ...w, photo: w.photo - 1 } : w));
}

export function draftReducer(
  draft: ListingDraft | null,
  action: DraftAction
): ListingDraft | null {
  const reduced = reduce(draft, action);
  // A worth typed, suggested or cleared moves the deposit default (ENG-349).
  const next =
    reduced && draft && action.type !== "reset" && reduced.fields.worth.value !== draft.fields.worth.value
      ? withDerivedDeposit(reduced)
      : reduced;
  return next && draft && action.type !== "reset" ? withoutStaleItems(draft, next) : next;
}

/**
 * What comes with it belongs to one sub-category (ENG-454): another one's choices would show as custom items over the
 * new category's list, its standard items unticked. So whatever changes the sub-category (the owner's pick, a run that
 * names another one, or a changed-photos run clearing the model's) drops them, and Review shows the new one's defaults.
 * Picking the category the model named (which only adds the id) is not a change.
 */
function withoutStaleItems(before: ListingDraft, next: ListingDraft): ListingDraft {
  if (!next.items) return next;
  const a = before.fields.category.value;
  const b = next.fields.category.value;
  return (a === null && b === null) || sameCategory(a, b) ? next : { ...next, items: null };
}

function reduce(draft: ListingDraft | null, action: DraftAction): ListingDraft | null {
  if (action.type === "reset") return action.draft;
  if (!draft) return draft;

  switch (action.type) {
    case "addPhoto":
      if (draft.photos.length >= MAX_PHOTOS) return draft;
      return {
        ...draft,
        photos: [...draft.photos, action.photo],
      };

    case "updatePhoto":
      return {
        ...draft,
        photos: draft.photos.map((p) => (p.id === action.id ? { ...p, ...action.patch } : p)),
      };

    case "replacePhoto": {
      if (action.index < 0 || action.index >= draft.photos.length) return draft;
      const photos = draft.photos.slice();
      photos[action.index] = action.photo;
      const photoNumber = action.index + 1;
      return {
        ...draft,
        photos,
        warnings: draft.warnings.filter((w) => w.photo !== photoNumber),
        // A "Keep it" was about the old photo in this slot, not the new one.
        dismissedWarnings: draft.dismissedWarnings.filter((k) => keyPhoto(k) !== photoNumber),
      };
    }

    case "removePhoto": {
      const index = draft.photos.findIndex((p) => p.id === action.id);
      if (index < 0) return draft;
      const photos = draft.photos.filter((p) => p.id !== action.id);
      let coverIndex = draft.coverIndex;
      if (index === coverIndex) coverIndex = 0;
      else if (index < coverIndex) coverIndex -= 1;
      return {
        ...draft,
        photos,
        coverIndex: Math.max(0, Math.min(coverIndex, photos.length - 1)),
        warnings: renumberWarningsAfterRemoval(draft.warnings, index + 1),
        dismissedWarnings: renumberDismissedAfterRemoval(draft.dismissedWarnings, index + 1),
      };
    }

    case "setCover": {
      const index = draft.photos.findIndex((p) => p.id === action.id);
      return index < 0 ? draft : { ...draft, coverIndex: index };
    }

    case "runStarted":
      // The run counter is not bumped here: a request refused before the
      // server creates a run (403, 429, a pre-stream 503) costs nothing, and
      // counting it would disable retries the server still allows. See
      // `serverRunCounted`.
      // `lastRunPhotoIds` moves only in `serverRunCounted`: a run the server
      // refuses has read nothing, so the photos are still unread.
      return {
        ...draft,
        // Photo numbers in old warnings — and old "Keep it" choices — refer
        // to the old photo set.
        warnings: [],
        dismissedWarnings: [],
        reviewNote: null,
      };

    case "serverRunCounted": {
      // Stale AI values go only once the server has accepted the run. Clearing
      // them at `runStarted` lost them for good when the request was then
      // refused (offline, a pre-stream 503, 403, 429), with no re-run offered.
      const next = action.clearStaleAi ? withoutStaleAi(draft) : draft;
      return {
        ...next,
        lastRunPhotoIds: action.sentPhotoIds ?? draft.lastRunPhotoIds,
        extractionRuns: draft.extractionRuns + 1,
      };
    }

    case "runsExhausted":
      // The server said 429 quota_runs: whatever we counted, there are none left.
      return draft.extractionRuns >= MAX_RUNS_PER_ATTEMPT
        ? draft
        : { ...draft, extractionRuns: MAX_RUNS_PER_ATTEMPT };

    case "mergeAi":
      return mergeAi(draft, action.event);

    case "addWarning": {
      const type = action.warning.type as WarningType;
      if (!KNOWN_WARNINGS.includes(type)) return draft;
      const warning: ListingWarning = {
        type,
        photo: action.warning.photo,
        reason: action.warning.reason,
      };
      const key = warningKey(warning);
      if (draft.warnings.some((w) => warningKey(w) === key)) return draft;
      return { ...draft, warnings: [...draft.warnings, warning] };
    }

    case "dismissWarning": {
      const key = warningKey(action.warning);
      if (draft.dismissedWarnings.includes(key)) return draft;
      return { ...draft, dismissedWarnings: [...draft.dismissedWarnings, key] };
    }

    case "editField":
      return editField(draft, action.field, action.value);

    case "confirmCondition": {
      const current = draft.fields.condition;
      // Agreeing with the model's guess keeps it the model's value; choosing
      // anything else is an edit of it.
      const source: FieldSource =
        current.source === "ai"
          ? action.value === draft.conditionProposal
            ? "ai"
            : "ai_edited"
          : editedSource(current.source);
      return {
        ...draft,
        conditionConfirmed: true,
        fields: {
          ...draft.fields,
          condition: { ...current, value: action.value, source },
        },
      };
    }

    case "confirmWorth": {
      const current = draft.fields.worth;
      if (current.source !== "ai" || parseWorth(current.value) === null) return draft;
      return { ...draft, fields: { ...draft.fields, worth: { ...current, source: "user" } } };
    }

    case "setNotDelivered":
      return (draft.notDelivered ?? false) === action.value
        ? draft
        : { ...draft, notDelivered: action.value };

    case "prefillLocation": {
      // A default, not an edit: only ever fills a field nobody has set.
      const current = draft.fields.location;
      if (current.source !== "empty" || current.value !== null) return draft;
      return {
        ...draft,
        fields: { ...draft.fields, location: { value: action.value, source: "user" } },
      };
    }

    case "setDepositRule":
      return withDerivedDeposit({ ...draft, depositRule: action.rule });

    case "setReviewNote":
      return draft.reviewNote === action.note ? draft : { ...draft, reviewNote: action.note };

    case "specsRequested":
      return { ...draft, specs: requestedSpecs(draft.specs, action.categoryId, action.requestId) };

    case "specsLoaded":
    case "specsUnavailable": {
      // Only the answer to the request the draft is waiting on. A category
      // change or a stale-photo reset drops the request id, so an answer for
      // a category the owner has left (the contract's `category_id` check)
      // or for the old photos never lands.
      const { specs } = draft;
      if (specs.requestId !== action.requestId || specs.status !== "loading") return draft;
      return {
        ...draft,
        specs:
          action.type === "specsLoaded"
            ? {
                ...specs,
                status: "ready",
                items: mergeOwnerSpecs(specsFromResponse(action.specs), specs.items),
              }
            : // No card from the server, but the owner's answers stand.
              { ...specs, status: "unavailable", items: ownerSpecs(specs) },
      };
    }

    case "setSpec": {
      const index = draft.specs.items.findIndex((spec) => spec.key === action.key);
      if (index < 0) return draft;
      const items = draft.specs.items.slice();
      // Saving the value a Check tag was on is the owner confirming it, so it
      // is theirs now and the tag goes, same as for a changed value.
      items[index] = {
        ...items[index],
        value: hasSpecValue(action.value) ? action.value : null,
        status: "user",
      };
      return { ...draft, specs: { ...draft.specs, items } };
    }

    case "setSaveAddressAs":
      return (draft.saveAddressAs ?? null) === action.value
        ? draft
        : { ...draft, saveAddressAs: action.value ?? undefined };

    case "setItems":
      return { ...draft, items: action.value };

    default:
      return draft;
  }
}

// ---- Derived state ----------------------------------------------------------

export function uploadedPhotos(draft: ListingDraft) {
  return draft.photos.filter((p) => p.status === "done" && p.remoteUrl);
}

/**
 * Whether the photos a run would be sent now differ from what the last
 * accepted run read. Compared against the uploaded photos only: a photo still
 * uploading when a run started counts once it lands, and one whose upload
 * failed counts only after a retry succeeds — a failed tile alone never makes
 * Continue spend another run on the same photos.
 */
export function photosChangedSinceRun(draft: ListingDraft) {
  const last = draft.lastRunPhotoIds;
  if (last === null) return true;
  const now = uploadedPhotos(draft).map((p) => p.id);
  return now.length !== last.length || now.some((id) => !last.includes(id));
}

/** Fields the model filled and nobody has changed — the L-14 "prefilled_count". */
export function prefilledCount(draft: ListingDraft) {
  return (Object.keys(draft.fields) as FieldName[]).filter(
    (name) => draft.fields[name].source === "ai"
  ).length;
}

export function canRunAgain(draft: ListingDraft) {
  return draft.extractionRuns < MAX_RUNS_PER_ATTEMPT;
}

export interface Requirement {
  key:
    | "rate"
    | "condition"
    | "category"
    | "title"
    | "description"
    | "location"
    | "worth"
    | "quantity"
    | "deposit";
  label: string;
}

/** What still blocks Preview, in the order Review lays the fields out (§8.4). */
export function missingRequirements(draft: ListingDraft): Requirement[] {
  const f = draft.fields;
  const missing: Requirement[] = [];
  if (toPlans(f.plans.value) === null) missing.push({ key: "rate", label: "price" });
  if (!draft.conditionConfirmed || !f.condition.value)
    missing.push({ key: "condition", label: "condition" });
  if (!f.category.value) missing.push({ key: "category", label: "category" });
  if (!f.title.value?.trim()) missing.push({ key: "title", label: "title" });
  if (!f.description.value?.trim())
    missing.push({ key: "description", label: "description" });
  // A pin with no name would reach the server as an empty `location`.
  if (!f.location.value?.locality?.trim())
    missing.push({ key: "location", label: "pickup location" });
  // Worth is needed to publish (it decides whether the owner must check the customer's ID at the handover). A figure the
  // model suggested counts only once the owner has confirmed or changed it.
  if (parseWorth(f.worth.value) === null || f.worth.source === "ai")
    missing.push({ key: "worth", label: "worth" });
  if (parseQuantity(f.quantity.value) === null) missing.push({ key: "quantity", label: "quantity" });
  // The deposit is derived from the price, so it is only named once there is
  // a price. After that an empty one means the owner cleared it: sending 0
  // would list the item with no deposit at all, which nobody chose.
  if (
    toPlans(f.plans.value) !== null &&
    !/^\d+(\.\d{1,2})?$/.test(f.security_deposit.value?.trim() ?? "")
  )
    missing.push({ key: "deposit", label: "deposit" });
  return missing;
}

export function stillNeededLabel(missing: Requirement[]) {
  if (missing.length === 0) return "";
  const labels = missing.map((m) => m.label);
  if (labels.length === 1) return `Still needed: ${labels[0]}`;
  return `Still needed: ${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
}

// ---- Persistence ------------------------------------------------------------

/**
 * What is written to storage. A photo that has not finished uploading has only
 * a local file behind it, which may be gone by the time the draft is resumed,
 * so only uploaded photos are kept (§7.2).
 */
export function serializeDraft(draft: ListingDraft): string {
  return JSON.stringify(withUploadedPhotosOnly(draft));
}

/**
 * The draft with its not-yet-uploaded photos dropped, and the photo numbers in
 * warnings and "Keep it" choices renumbered to match — kept as-is they would
 * point at the wrong photo (or none) after a resume.
 */
function withUploadedPhotosOnly(draft: ListingDraft): ListingDraft {
  const isUploaded = (p: PhotoItem) => p.status === "done" && Boolean(p.remoteUrl);
  if (draft.photos.every(isUploaded)) return draft;
  let warnings = draft.warnings;
  let dismissedWarnings = draft.dismissedWarnings;
  // Highest first, so each removal leaves the lower numbers untouched.
  for (let n = draft.photos.length; n >= 1; n--) {
    if (isUploaded(draft.photos[n - 1])) continue;
    warnings = renumberWarningsAfterRemoval(warnings, n);
    dismissedWarnings = renumberDismissedAfterRemoval(dismissedWarnings, n);
  }
  const cover = draft.photos[draft.coverIndex];
  const photos = draft.photos.filter(isUploaded);
  const coverIndex = cover ? Math.max(0, photos.indexOf(cover)) : 0;
  return { ...draft, photos, coverIndex, warnings, dismissedWarnings };
}

/** A draft stored before ENG-281 priced by `rate`: that is a day plan, its source kept. */
function withPlans(fields: Partial<DraftFields> & { rate?: { value: string | null; source: FieldSource } }) {
  const { rate, ...rest } = fields;
  if (rest.plans || !rate?.value) return rest;
  return { ...rest, plans: { value: [{ unit: "day" as const, price: rate.value, min: 1 }], source: rate.source } };
}

/** Parse a stored draft; null when it is missing, malformed or expired. */
export function hydrateDraft(raw: string | null, now: number): ListingDraft | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as ListingDraft;
    if (!parsed || typeof parsed.attemptId !== "string" || !parsed.fields) return null;
    if (typeof parsed.startedAt !== "number" || now - parsed.startedAt > DRAFT_MAX_AGE_MS) {
      return null;
    }
    const base = createDraft(parsed.attemptId, parsed.startedAt);
    const draft = withUploadedPhotosOnly({
      ...base,
      ...parsed,
      fields: { ...base.fields, ...withPlans(parsed.fields) },
      photos: parsed.photos ?? [],
      dismissedWarnings: parsed.dismissedWarnings ?? [],
      warnings: parsed.warnings ?? [],
      specs: hydrateSpecs(parsed.specs),
      // Absent on drafts stored before ENG-25; anything else unknown is dropped
      // rather than sent to the address API as a type.
      saveAddressAs: (ADDRESS_TYPES as readonly string[]).includes(parsed.saveAddressAs ?? "")
        ? parsed.saveAddressAs
        : undefined,
    });
    return {
      ...draft,
      coverIndex: Math.min(Math.max(0, draft.coverIndex ?? 0), Math.max(0, draft.photos.length - 1)),
    };
  } catch {
    return null;
  }
}

/** For the resume sheet: "Finish your {title or 'last'} listing?" */
export function draftDisplayTitle(draft: ListingDraft) {
  return draft.fields.title.value?.trim() || "last";
}

/** A draft worth offering back: anything beyond a freshly opened L-12. */
export function isDraftWorthResuming(draft: ListingDraft) {
  return (
    draft.photos.length > 0 ||
    // The quantity starts at 1 in every draft, so only another number counts.
    draft.fields.quantity.value !== DEFAULT_QUANTITY ||
    (Object.keys(draft.fields) as FieldName[]).some(
      (n) => n !== "quantity" && draft.fields[n].value !== null
    )
  );
}
