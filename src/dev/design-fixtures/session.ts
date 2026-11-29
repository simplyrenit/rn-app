/**
 * The design session (dev builds only): while a fixture that has a `session` is on, the global context reports a
 * signed-in user (the fixture's) so signed-in screens can be diffed on a signed-out device, without any real token.
 *
 * Kept free of imports so the global context can reach it (through its one `__DEV__` require) without pulling in
 * the registry and every fixture. The interceptor sets it from activateFixture/deactivateFixture.
 */
import type { MyDetailsResponse } from "@/lib/my-details";

// Exported so a release bundle that contained this module would show it (README, release safety).
export const RENIT_DEV_DESIGN_SESSION_MARKER = "RENIT_DEV_DESIGN_SESSION_MARKER";

export type DesignSession = {
  user: MyDetailsResponse;
  /** In memory only, for the screens that gate on `authTokens && isAuthenticated`; never stored, never sent. */
  tokens: { access_token: string; refresh_token: string };
};

let session: DesignSession | null = null;
const listeners = new Set<(s: DesignSession | null) => void>();

export function designSession() {
  return session;
}

export function setDesignSession(user: MyDetailsResponse | null) {
  const next = user ? { user, tokens: { access_token: "design-session", refresh_token: "design-session" } } : null;
  if (!next && !session) return;
  session = next;
  listeners.forEach((listener) => listener(session));
}

/** Calls `listener` now and on every change; returns the unsubscribe. */
export function subscribeDesignSession(listener: (s: DesignSession | null) => void) {
  listeners.add(listener);
  listener(session);
  return () => {
    listeners.delete(listener);
  };
}

// ENG-440-B: any fixture (with or without a session) and DevKit draw light, as every Figma frame does, so a phone in
// Night mode diffs without its settings being touched. Two sources, so DevKit unmounting under a fixture (or
// `fixture/off` over DevKit) does not turn the other's light off. DevKit counts mounts: a dev link replaces one DevKit
// with the next, and the new one mounts before the old one's cleanup runs.
let fixtureLight = false;
let kitMounts = 0;
const lightListeners = new Set<(on: boolean) => void>();
const lightOn = () => fixtureLight || kitMounts > 0;

function changeLight(change: () => void) {
  const before = lightOn();
  change();
  if (lightOn() !== before) lightListeners.forEach((listener) => listener(lightOn()));
}

/** Set by the interceptor on activateFixture/deactivateFixture. */
export function setFixtureLight(on: boolean) {
  changeLight(() => {
    fixtureLight = on;
  });
}

/** Called by DevKit on mount; returns the release for its unmount. */
export function holdKitLight() {
  changeLight(() => {
    kitMounts += 1;
  });
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    changeLight(() => {
      kitMounts -= 1;
    });
  };
}

/** Calls `listener` now and on every change; returns the unsubscribe. */
export function subscribeDesignLight(listener: (on: boolean) => void) {
  lightListeners.add(listener);
  listener(lightOn());
  return () => {
    lightListeners.delete(listener);
  };
}
