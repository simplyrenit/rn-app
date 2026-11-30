/**
 * DevFixture (ENG-426, dev builds only): turns a design fixture on (or `off`) and opens its screen. Opened by
 * `renit-qa://dev/fixture/<frameId>` (src/dev/links.ts).
 *
 * Switching empties React Query and loads again what the app loads at launch (the user, the category list), so
 * nothing from before the switch is left on screen. It runs here, inside the providers, because those loaders
 * live in the global context. A fixture with a `session` signs the app in as its user for as long as it is on
 * (design-fixtures/session.ts); turning it off brings back the device's own auth state.
 *
 * Reached only through `__DEV__ ? require(...) : null` in nav.tsx: release bundles never contain it.
 */
import { useGlobalContext } from "@/context/global-context";
import { activateFixture, deactivateFixture } from "@/dev/design-fixtures/interceptor";
import { FIXTURES } from "@/dev/design-fixtures/registry";
import { RouteProps, useTypedNavigation } from "@/lib/types";
import { useRoute } from "@react-navigation/native";
import React, { useEffect } from "react";
import { LogBox, Platform, View } from "react-native";
import { useQueryClient } from "react-query";

// Exported so a release bundle that contained this module would show it (README, release safety).
export const RENIT_DEV_FIXTURE_SCREEN_MARKER = "RENIT_DEV_FIXTURE_SCREEN_MARKER";

export default function DevFixtureScreen() {
  const { params } = useRoute<RouteProps<"DevFixture">>();
  const navigation = useTypedNavigation();
  const queryClient = useQueryClient();
  const { fetchUserDetails, fetchCategories } = useGlobalContext();

  useEffect(() => {
    const { frameId } = params;
    const on = frameId !== "off" && activateFixture(frameId);
    if (!on) deactivateFixture();
    // A fixture's refused requests log errors, and LogBox's toasts would sit over the bottom bar in every screenshot.
    // They still reach the Metro log.
    LogBox.ignoreAllLogs(on);
    // Tagged with the platform right after the id: one Metro serves both devices in a parallel run, and frame_diff.py
    // waits for its own platform's exact line (`on: 2095:23972` alone would also match `on: 2095:23972.s360`).
    const tag = `(${Platform.OS})`;
    if (frameId !== "off" && !on) console.warn("[design-fixture]", `no fixture for ${frameId} ${tag}; fixtures are off`);
    else console.log("[design-fixture]", on ? `on: ${frameId} ${tag}` : `off ${tag}`);
    queryClient.clear();
    // Settled, not all: a failed reload must still open the screen, which shows the failure itself.
    void Promise.allSettled([fetchUserDetails(), fetchCategories()]).then(() => {
      const fixture = on ? FIXTURES[frameId] : null;
      // A reset, not a replace: screens a previous fixture opened stayed under this one, re-read this fixture's
      // responses (a Booking screen crashed on the window fixture's body) and changed what stack-aware screens
      // drew (KycStatus's "Back to your booking" when a ReviewAndBook was left below; ENG-430).
      if (!fixture) navigation.reset({ index: 0, routes: [{ name: "MainTabs" }] });
      else if (fixture.route === "MainTabs") navigation.reset({ index: 0, routes: [{ name: "MainTabs", params: fixture.params }] });
      else navigation.reset({ index: 1, routes: [{ name: "MainTabs" }, { name: fixture.route, params: fixture.params }] });
    });
  }, [params.frameId]);

  return <View style={{ flex: 1 }} />;
}
