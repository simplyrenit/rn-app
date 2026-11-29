/**
 * The driving licence check (ENG-448), for renting a motor vehicle: what the DL number and date of birth inputs keep,
 * which classes count, and the words for the screen, the Profile row, the price screen's card and the shop's customer
 * line. No network and no React here, so all of it is unit-tested.
 *
 * The DL number and date of birth live only in the screen's state: nothing here stores, logs or returns one beyond the
 * value it was handed.
 */
import { kycDate } from "@/lib/kyc";
import type { DrivingLicence } from "@/lib/types";

/** What the DL number input keeps: upper case, and none of the spaces, hyphens or slashes licences print. */
export const cleanDl = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 18);

/**
 * A plausible Indian DL number once cleaned: the state's two letters, an RTO code, then digits. The same shape rn-kyc
 * accepts (11 to 18 characters), so no licence it would check is refused here; this only saves a round trip for an
 * obvious typo.
 */
export const DL_PATTERN = /^[A-Z]{2}[0-9A-Z]{2,5}[0-9]{7,11}$/;
export const DL_ERROR = "Enter the licence number as printed on your card, starting with the state's 2 letters.";
export const DOB_ERROR = "Enter your date of birth as DD/MM/YYYY, as on your licence.";

/** What the date of birth input keeps: up to 8 digits, with the slashes put in as they are typed ("15/01/2000"). */
export function dobInput(text: string): string {
  const digits = text.replace(/\D/g, "").slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join("/");
}

/**
 * "15/01/2000" → "2000-01-15", what the API takes; null for a date that does not exist, or one less than 16 years ago
 * (nobody younger holds a licence). Built from the typed parts, never with `toISOString`: in India a local midnight is
 * the day before in UTC.
 */
export function dobIso(text: string, now: Date = new Date()): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!match) return null;
  const [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const at = new Date(Date.UTC(year, month - 1, day));
  if (at.getUTCFullYear() !== year || at.getUTCMonth() !== month - 1 || at.getUTCDate() !== day) return null;
  if (year < 1900 || at.getTime() > Date.UTC(now.getFullYear() - 16, now.getMonth(), now.getDate())) return null;
  return `${match[3]}-${match[2]}-${match[1]}`;
}

/** The classes of the licence check in force; none when there is none, or it has run out. */
export function dlClasses(dl: DrivingLicence | null | undefined, now: Date = new Date()): string[] {
  return dl?.valid_until && new Date(dl.valid_until).getTime() > now.getTime() ? dl.classes : [];
}

/**
 * ENG-470: a licence in force can be checked again from this many days before it runs out, rn-kyc's RENEW_WINDOW
 * (earlier, rn-kyc answers `already_verified`). The expiry reminders send people here.
 */
export const DL_RENEW_DAYS = 30;

/** A licence in force that may be checked again now: not while a re-check waits for a reviewer. */
export function dlRenewable(dl: DrivingLicence | null | undefined, now: Date = new Date()): boolean {
  if (dl?.state === "awaiting_review") return false;
  const until = dl?.valid_until ? new Date(dl.valid_until).getTime() : 0;
  return dlClasses(dl, now).length > 0 && until - now.getTime() <= DL_RENEW_DAYS * 86_400_000;
}

/** A category asks for any one of its classes (`licence_classes`). */
export const dlCovers = (held: string[], needed: string[]) => needed.some((code) => held.includes(code));

/** `validation_error` names fields by path; the form knows the two by their last segment. */
export function dlFieldErrors(details: Record<string, unknown> | null) {
  const out = { dl: false, dob: false, consent: false, other: false };
  const fields = details?.fields;
  if (!fields || typeof fields !== "object") return { ...out, other: true };
  for (const path of Object.keys(fields)) {
    const name = path.split(".").pop();
    if (name === "dl_number") out.dl = true;
    else if (name === "dob") out.dob = true;
    else if (name === "consent_version") out.consent = true;
    else out.other = true;
  }
  return out;
}

/** What the screen says after a submit, from the state the answer came back with. */
export function dlResult(dl: DrivingLicence | null | undefined, now: Date = new Date()) {
  const held = dlClasses(dl, now);
  // A re-check waiting for review (its state is the newest check's; the classes are the licence still in force).
  if (dl?.state === "awaiting_review") {
    return {
      ok: true,
      title: "Your driving licence is being reviewed",
      body: "Our team is checking it. You'll see the result in Profile, under KYC.",
    };
  }
  if (held.length && dl?.valid_until) {
    const body = `${held.join(", ")} · valid until ${kycDate(dl.valid_until)}`;
    if (dl.state === "rejected") {
      // A re-check refused while the licence before it still counts: say so, and Try again opens the form.
      return {
        ok: false,
        title: "We couldn't verify your driving licence",
        body: `Check the number and date of birth, and try again. Your current check stays valid until ${kycDate(dl.valid_until)}.`,
      };
    }
    if (dlRenewable(dl, now)) {
      // Checking again gives the same date while the licence itself is the one running out: it is renewed first.
      return {
        ok: true,
        renew: true,
        title: "Driving licence verified",
        body: `${body}. Check it again to keep booking vehicles after that; if the licence itself expires, renew it first.`,
      };
    }
    return { ok: true, title: "Driving licence verified", body };
  }
  return {
    ok: false,
    title: "We couldn't verify your driving licence",
    body: "Check the number and date of birth, and try again.",
  };
}

/**
 * The Driving licence row under Profile's KYC card, for someone whose KYC is valid. Null from an older API, which sends
 * no `driving_licence` at all (`undefined`; `null` is "never started").
 */
export function dlRow(dl: DrivingLicence | null | undefined, now: Date = new Date()): { text: string | null; action: string | null } | null {
  if (dl === undefined) return null;
  const held = dlClasses(dl, now);
  if (held.length && dl?.valid_until) {
    const text = `✓ ${held.join(", ")} · valid until ${kycDate(dl.valid_until)}`;
    if (dl.state === "rejected") return { text: `${text}. We couldn't verify the new check.`, action: "Try again" };
    return { text, action: dlRenewable(dl, now) ? "Check again" : null };
  }
  if (dl?.state === "awaiting_review") return { text: "Being reviewed", action: null };
  if (dl?.state === "rejected") return { text: "We couldn't verify it. Check the number and date of birth.", action: "Try again" };
  return { text: null, action: "Add driving licence" };
}

export interface DlCardCopy {
  title: string;
  body: string;
  /** The button that opens the licence screen; none where it cannot help. */
  action: string | null;
}

/**
 * The price screen's card for `driving_licence_needed`. The quote names only the code; Book now's 403 also names the
 * classes the vehicle needs (`needed`). No digit and no rupee figure, like the ID check's card.
 * `checking`: the quote is being read again, so a licence that was just approved is not yet called the wrong one.
 */
export function dlCardCopy(
  dl: DrivingLicence | null | undefined,
  needed: string[] | null = null,
  checking = false,
  now: Date = new Date()
): DlCardCopy {
  const held = dlClasses(dl, now);
  if (held.length) {
    if (checking || (needed && dlCovers(held, needed))) {
      // The quote was read before the approval reached it; it is read again on focus.
      return { title: "Your driving licence is verified", body: "Checking this vehicle again…", action: null };
    }
    return {
      title: "Your driving licence doesn't cover this vehicle",
      // No class codes here: some (3W-NT) have digits, and this card never shows one.
      body: "Your verified licence isn't for this kind of vehicle.",
      action: null,
    };
  }
  if (dl?.state === "awaiting_review") {
    return {
      title: "Your driving licence is being reviewed",
      body: "You can book this vehicle once it's approved.",
      action: null,
    };
  }
  if (dl?.state === "rejected") {
    return {
      title: "We couldn't verify your driving licence",
      body: "Check the number and date of birth, and try again.",
      action: "Try again",
    };
  }
  return {
    title: "Verify your driving licence to book this vehicle",
    body: "Your licence number and date of birth. It takes a minute.",
    action: "Verify driving licence",
  };
}
