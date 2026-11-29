/**
 * Design drafts (ENG-434, dev builds only): the capture records a design fixture shows, as if this phone held them, so a
 * frame of the capture's checklist or a record card's upload can be diffed without walking the camera.
 *
 * Kept free of imports, like session.ts, so `backend/capture-jobs.ts` and the capture screen can reach it through one
 * `__DEV__` require without pulling in the registry. The interceptor sets it from activateFixture/deactivateFixture.
 * A seeded draft is only ever read: it never enters the capture queue, AsyncStorage or the uploader, so a `captureQueue`
 * update on its id finds nothing and does nothing.
 */
import type { CaptureDraft } from "@/lib/capture";

// Exported so a release bundle that contained this module would show it (README, release safety).
export const RENIT_DEV_DESIGN_DRAFTS_MARKER = "RENIT_DEV_DESIGN_DRAFTS_MARKER";

let drafts: CaptureDraft[] = [];

export function setDesignDrafts(next: CaptureDraft[] | null) {
  drafts = next ?? [];
}

export function designDrafts(): CaptureDraft[] {
  return drafts;
}

export function isDesignDraft(id: string): boolean {
  return drafts.some((draft) => draft.id === id);
}
