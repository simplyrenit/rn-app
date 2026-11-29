import { describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { QueryClient, QueryClientProvider } from "react-query";
// No type package for it is installed (it comes with jest-expo); the tests only need create and act.
// @ts-ignore
import TestRenderer, { act } from "react-test-renderer";

jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
  },
}));
jest.mock("@/lib/my-details", () => ({ cancelMyDetailsRequest: jest.fn(), fetchMyDetailsRequest: jest.fn() }));
jest.mock("@/lib/auth-fns", () => ({
  getAuthTokens: jest.fn(async () => null),
  getHasSeenWelcome: jest.fn(async () => true),
  removeAuthTokens: jest.fn(async () => undefined),
  setAuthTokens: jest.fn(async () => undefined),
  setHasSeenWelcome: jest.fn(async () => undefined),
}));
jest.mock("@/lib/config", () => ({ GET_CATEGORIES: "categories/", MY_DETAILS_ENDPOINT: "me/" }));
jest.mock("@/lib/session-end", () => ({ sessionEndText: () => ({ title: "", message: "" }) }));
jest.mock("@/lib/sign-out", () => ({ endSessionOnServer: jest.fn(async () => undefined) }));
jest.mock("@/lib/firebase", () => ({
  authenticateFirebase: jest.fn(async () => undefined),
  signOutFirebase: jest.fn(async () => undefined),
}));
jest.mock("@/lib/networkUtils", () => ({
  __esModule: true,
  default: { defaults: { headers: {} }, get: jest.fn(async () => ({ data: [] })) },
  resetSessionExpiryNotice: jest.fn(),
  setSessionExpiredHandler: jest.fn(),
}));
jest.mock("@/lib/toast", () => ({ toast: { error: jest.fn() } }));
let mockScheme: "light" | "dark" | null = null;
jest.mock("react-native/Libraries/Utilities/useColorScheme", () => ({ __esModule: true, default: () => mockScheme }));

// eslint-disable-next-line import/first
import { GlobalProvider, useGlobalContext } from "../global-context";

let ctx: ReturnType<typeof useGlobalContext>;
function Probe() {
  ctx = useGlobalContext();
  return null;
}

describe("logout", () => {
  it("leaves nothing of the account in the query cache for the next one", async () => {
    // No garbage-collection timers, which would keep Jest running if this ever fails.
    const queryClient = new QueryClient({ defaultOptions: { queries: { cacheTime: Infinity } } });
    await act(async () => {
      TestRenderer.create(
        <QueryClientProvider client={queryClient}>
          <GlobalProvider>
            <Probe />
          </GlobalProvider>
        </QueryClientProvider>
      );
    });
    // The two keys that name no account, and one that does.
    queryClient.setQueryData(["favorites"], [{ name: "PRO_asha_1" }]);
    queryClient.setQueryData(["booking", "RN-24831"], { number: "RN-24831" });
    queryClient.setQueryData(["bookings", "asha", true], []);

    await act(async () => {
      await ctx.logout();
    });

    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
    expect(queryClient.getQueryData(["favorites"])).toBeUndefined();
    expect(queryClient.getQueryData(["booking", "RN-24831"])).toBeUndefined();
  });
});

describe("design session (dev builds)", () => {
  const { setDesignSession } = require("@/dev/design-fixtures/session") as typeof import("@/dev/design-fixtures/session");
  const authFns = require("@/lib/auth-fns");
  const myDetails = require("@/lib/my-details");
  const firebase = require("@/lib/firebase");
  const storage = require("@react-native-async-storage/async-storage").default;
  const axiosInstance = require("@/lib/networkUtils").default;
  const person = (first: string, username: string) => ({
    username,
    firebase_uid: "",
    email: `${username}@example.com`,
    first_name: first,
    last_name: "Test",
    phone: "",
    image: null,
    business_name: null,
    account_type: "user",
    merchant_approval_status: null,
  });

  const mount = async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { cacheTime: Infinity } } });
    await act(async () => {
      TestRenderer.create(
        <QueryClientProvider client={queryClient}>
          <GlobalProvider>
            <Probe />
          </GlobalProvider>
        </QueryClientProvider>
      );
    });
  };
  const authState = () => ({
    authTokens: ctx.authTokens,
    isAuthenticated: ctx.isAuthenticated,
    userDetails: ctx.userDetails,
    userDetailsFailed: ctx.userDetailsFailed,
    header: axiosInstance.defaults.headers.Authorization,
  });
  // Everything that would write or end a real session.
  const writes = () =>
    [
      authFns.setAuthTokens,
      authFns.removeAuthTokens,
      storage.setItem,
      storage.removeItem,
      firebase.authenticateFirebase,
      firebase.signOutFirebase,
      myDetails.fetchMyDetailsRequest,
    ].map((fn: jest.Mock) => fn.mock.calls.length);

  it("overlays a signed-in device and restores it exactly, writing nothing", async () => {
    const tokens = { access_token: "real-access", refresh_token: "real-refresh" };
    authFns.getAuthTokens.mockImplementation(async () => tokens);
    myDetails.fetchMyDetailsRequest.mockImplementation(async () => person("Real", "real_user"));
    await mount();
    const before = authState();
    expect(before).toMatchObject({ isAuthenticated: true, userDetails: { name: "Real Test" }, header: "Bearer real-access" });
    const calls = writes();

    await act(async () => setDesignSession(person("Riya", "riya_sharma") as never));
    // The device keeps its own tokens; only the user on screen changes.
    expect(authState()).toEqual({ ...before, userDetails: expect.objectContaining({ name: "Riya Test", username: "riya_sharma" }) });
    // A refetch in the session (the AppState listener, DevFixture's reload) must not touch the real state.
    await act(async () => ctx.fetchUserDetails());

    await act(async () => setDesignSession(null));
    expect(authState()).toEqual(before);
    expect(writes()).toEqual(calls);
  });

  it("signs a signed-out device in for the session only, with in-memory tokens", async () => {
    authFns.getAuthTokens.mockImplementation(async () => null);
    await mount();
    const before = authState();
    expect(before).toMatchObject({ isAuthenticated: false, authTokens: null, header: undefined });
    const calls = writes();

    await act(async () => setDesignSession(person("Riya", "riya_sharma") as never));
    expect(authState()).toMatchObject({
      isAuthenticated: true,
      authTokens: { access_token: "design-session" },
      userDetails: { name: "Riya Test" },
      header: undefined,
    });

    await act(async () => setDesignSession(null));
    expect(authState()).toEqual(before);
    expect(writes()).toEqual(calls);
  });

  it("draws light for the session whatever the system scheme, and gives the device's back after", async () => {
    mockScheme = "dark";
    try {
      await mount();
      expect(ctx.theme).toBe("dark");
      await act(async () => setDesignSession(person("Riya", "riya_sharma") as never));
      expect(ctx.theme).toBe("light");
      await act(async () => setDesignSession(null));
      expect(ctx.theme).toBe("dark");
    } finally {
      mockScheme = null;
    }
  });

  it("draws light for a session-less fixture and for DevKit too (ENG-440-B), and the system scheme after", async () => {
    const { holdKitLight, setFixtureLight } = require("@/dev/design-fixtures/session") as typeof import("@/dev/design-fixtures/session");
    mockScheme = "dark";
    try {
      await mount();
      expect(ctx.theme).toBe("dark");
      await act(async () => setFixtureLight(true));
      expect(ctx.theme).toBe("light");
      await act(async () => setFixtureLight(false));
      expect(ctx.theme).toBe("dark");
      let release = () => {};
      await act(async () => {
        release = holdKitLight();
      });
      expect(ctx.theme).toBe("light");
      await act(async () => release());
      expect(ctx.theme).toBe("dark");
    } finally {
      mockScheme = null;
    }
  });
});
