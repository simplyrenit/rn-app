import { describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { QueryClient, QueryClientProvider } from "react-query";
// No type package for it is installed (it comes with jest-expo); the tests only need create and act.
// @ts-ignore
import TestRenderer, { act } from "react-test-renderer";
import axios from "axios";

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

// eslint-disable-next-line import/first
import { BOOT_DETAILS_WAIT_MS, GlobalProvider, useGlobalContext } from "../global-context";
// eslint-disable-next-line import/first
import { getAuthTokens } from "@/lib/auth-fns";
// eslint-disable-next-line import/first
import { fetchMyDetailsRequest } from "@/lib/my-details";

let ctx: ReturnType<typeof useGlobalContext>;
function Probe() {
  ctx = useGlobalContext();
  return null;
}

function mount() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { cacheTime: Infinity } } });
  return TestRenderer.create(
    <QueryClientProvider client={queryClient}>
      <GlobalProvider>
        <Probe />
      </GlobalProvider>
    </QueryClientProvider>
  );
}

// Navigation keeps the splash up until boot settles (ENG-477), so every boot must settle.
describe("boot", () => {
  it("settles signed out when the stored sign-in cannot be read", async () => {
    (getAuthTokens as jest.Mock<any>).mockRejectedValueOnce(new Error("storage"));
    jest.spyOn(console, "error").mockImplementationOnce(() => {});
    await act(async () => {
      mount();
    });
    expect(ctx.loading).toBe(false);
    expect(ctx.isAuthenticated).toBe(false);
  });

  it("opens the app signed in when the account's details are slow, and fills them in later", async () => {
    jest.useFakeTimers();
    try {
      (getAuthTokens as jest.Mock<any>).mockResolvedValue({ access_token: "a", refresh_token: "r" });
      let answer: (value: unknown) => void = () => {};
      (fetchMyDetailsRequest as jest.Mock<any>).mockImplementation(() => new Promise((resolve) => (answer = resolve)));
      await act(async () => {
        mount();
      });
      expect(ctx.loading).toBe(true);

      await act(async () => {
        jest.advanceTimersByTime(BOOT_DETAILS_WAIT_MS);
      });
      expect(ctx.loading).toBe(false);
      expect(ctx.isAuthenticated).toBe(true);
      expect(ctx.userDetails).toBeNull();

      await act(async () => {
        answer({ username: "AGENT_QA_ENG-477", first_name: "A", last_name: "B", email: "", account_type: "customer" });
      });
      expect(ctx.userDetails?.username).toBe("AGENT_QA_ENG-477");
    } finally {
      (getAuthTokens as jest.Mock<any>).mockResolvedValue(null);
      jest.useRealTimers();
    }
  });

  it("stays signed out when the person signs out while the slow details are still loading", async () => {
    jest.useFakeTimers();
    try {
      const tokens = { access_token: "a", refresh_token: "r" };
      (getAuthTokens as jest.Mock<any>).mockResolvedValue(tokens);
      // One request shared by every caller, as fetchMyDetailsRequest dedupes it.
      let fail: (error: unknown) => void = () => {};
      const pending = new Promise((_, reject) => (fail = reject));
      (fetchMyDetailsRequest as jest.Mock<any>).mockImplementation(() => pending);
      await act(async () => {
        mount();
      });
      await act(async () => {
        jest.advanceTimersByTime(BOOT_DETAILS_WAIT_MS);
      });
      expect(ctx.isAuthenticated).toBe(true);

      (getAuthTokens as jest.Mock<any>).mockResolvedValue(null);
      await act(async () => {
        await ctx.logout();
      });
      // What cancelMyDetailsRequest() does to the request boot is still waiting on.
      await act(async () => {
        fail(new axios.CanceledError());
      });
      expect(ctx.isAuthenticated).toBe(false);
      expect(ctx.authTokens).toBeNull();
    } finally {
      (getAuthTokens as jest.Mock<any>).mockResolvedValue(null);
      jest.useRealTimers();
    }
  });
});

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
