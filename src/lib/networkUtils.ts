import axios, { AxiosError, AxiosRequestConfig } from "axios";
import { GET_CATEGORIES, GET_REFRESH_TOKEN } from "./config";
import { getAuthTokens, setAuthTokens } from "./auth-fns";
import { SessionEnd, sessionEndFrom } from "./session-end";

const NETWORK_LOG_PREFIX = "[network]";
let requestCounter = 0;

// When the server explicitly rejects a refresh token the session is over, but
// this module cannot import the global context (that context imports this
// module), so the provider registers a callback here instead.
type SessionExpiredHandler = (end: SessionEnd) => void;
let onSessionExpired: SessionExpiredHandler | null = null;
// Several requests usually fail together when a session expires. Without this
// guard each one would fire its own logout and its own "signed out" toast.
let sessionExpiryNotified = false;

export const setSessionExpiredHandler = (handler: SessionExpiredHandler | null) => {
  onSessionExpired = handler;
};

// Called after a successful sign-in so the next expiry is reported again.
export const resetSessionExpiryNotice = () => {
  sessionExpiryNotified = false;
};

type RequestMetadata = {
  requestId: number;
  startedAt: number;
};

interface NetworkRequestConfig extends AxiosRequestConfig {
  _retry?: boolean;
  metadata?: RequestMetadata;
}

const REDACTED_KEYS = new Set([
  "password",
  "current_password",
  "new_password",
  "access_token",
  "refresh_token",
  "refresh",
  "authorization",
  "token",
  "id_token",
  "identityToken",
  // Merchant verification: identity numbers, and the one-time verification link.
  "pan",
  "gstin",
  "next_action",
  // The driving licence check (ENG-448): never logged, even in a dev build.
  "dl_number",
  "dob",
  // The owner's bank account (ENG-135). The server never stores it either.
  "account_number",
]);

const summarizeArray = (value: unknown[]) => {
  const firstItem = value[0];

  return {
    type: "array",
    length: value.length,
    sampleKeys:
      firstItem && typeof firstItem === "object" && !Array.isArray(firstItem)
        ? Object.keys(firstItem as Record<string, unknown>).slice(0, 8)
        : undefined,
  };
};

const summarizeObject = (value: Record<string, unknown>) => {
  const keys = Object.keys(value);

  return {
    type: "object",
    keys: keys.slice(0, 10),
    totalKeys: keys.length,
    totalResults:
      typeof value.total_results === "number" ? value.total_results : undefined,
    resultCount: Array.isArray(value.results) ? value.results.length : undefined,
  };
};

const sanitizeValue = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item));
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, nestedValue]) => [
        key,
        REDACTED_KEYS.has(key) ? "[REDACTED]" : sanitizeValue(nestedValue),
      ])
    );
  }

  return value;
};

export const summarizeValue = (value: unknown): unknown => {
  // A string cannot be redacted by key. A retried request carries its body as serialised
  // JSON, password or PAN included, so a string is described and never printed.
  if (typeof value === "string") {
    return { type: "string", length: value.length };
  }

  const sanitizedValue = sanitizeValue(value);

  if (Array.isArray(sanitizedValue)) {
    return summarizeArray(sanitizedValue);
  }

  if (sanitizedValue && typeof sanitizedValue === "object") {
    return summarizeObject(sanitizedValue as Record<string, unknown>);
  }

  return sanitizedValue;
};

const buildRequestUrl = (config: AxiosRequestConfig): string => {
  const baseUrl = config.baseURL ?? "";
  const requestUrl = config.url ?? "";

  if (requestUrl.startsWith("http://") || requestUrl.startsWith("https://")) {
    return requestUrl;
  }

  return `${baseUrl}${requestUrl}`;
};

const getDurationMs = (config?: NetworkRequestConfig): number | undefined => {
  if (!config?.metadata?.startedAt) {
    return undefined;
  }

  return Date.now() - config.metadata.startedAt;
};

const getAuthAttached = (config?: AxiosRequestConfig): boolean => {
  const headers = config?.headers as
    | Record<string, unknown>
    | undefined;

  const authorizationHeader =
    headers?.Authorization ?? headers?.authorization;

  return typeof authorizationHeader === "string"
    ? authorizationHeader.includes("Bearer ")
    : false;
};

/**
 * Which contract this build speaks, sent as `X-Renit-Client` on every call (unified delivery B1). The app's version
 * strings are never bumped, so the server reads this integer instead: it offers the Renit courier only to a client at
 * or above its `COURIER_MIN_CLIENT`. Bump it by one whenever the courier contract (b1-plan §2) changes.
 */
// 2 (ENG-309): the first build with the owner's courier screens (Packed, Handed to rider). The server's
// `COURIER_MIN_CLIENT` is set to this number before `COURIER_ON`.
// 3 (ENG-351): the first build with the customer's ID check. Below the server's `ID_CHECK_MIN_CLIENT`, a customer who
// needs the check is told to update the app (`app_update_needed`).
// 4 (ENG-408): courier slots at any hour, labelled "Fri night" before 4 am, and "OK if it arrives early" on the first pick.
// 5 (ENG-448): the first build with the driving licence check. Below the server's `DL_CHECK_MIN_CLIENT`, a customer
// booking a vehicle that needs a licence is told to update the app (`app_update_needed`).
export const RENIT_CLIENT = 5;

// Create axios instance with shared timeout/header defaults.
const axiosInstance = axios.create({
  timeout: 30000,
  headers: {
    "Content-Type": "application/json",
    "X-Renit-Client": String(RENIT_CLIENT),
  },
});

/**
 * Trade the stored refresh token for a new access token and install it, the
 * same way the 401 interceptor below always has. Shared so a transport that
 * cannot go through Axios (the listing flow's SSE stream) refreshes the same
 * way instead of growing its own copy. Throws when there is no refresh token
 * or the server refuses it; the caller decides what that means.
 */
export const refreshAccessToken = async (): Promise<string> => {
  const tokens = await getAuthTokens();
  if (!tokens?.refresh_token) {
    throw new Error("No refresh token stored");
  }

  const response = await axios.post(GET_REFRESH_TOKEN, {
    refresh: tokens.refresh_token,
  });
  const access = response.data.access as string;

  await setAuthTokens({
    access_token: access,
    refresh_token: tokens.refresh_token,
  });
  axiosInstance.defaults.headers.Authorization = `Bearer ${access}`;
  return access;
};

/** Seconds until a JWT's `exp`, or null when the token cannot be read. */
const secondsUntilExpiry = (jwt: string): number | null => {
  try {
    const payload = jwt.split(".")[1];
    if (!payload) return null;
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const decoded = JSON.parse(globalThis.atob(padded)) as { exp?: number };
    return typeof decoded.exp === "number" ? decoded.exp - Date.now() / 1000 : null;
  } catch {
    return null;
  }
};

/**
 * An access token with at least `minValiditySeconds` left, refreshing first if
 * needed. For requests that bypass the interceptor — react-native-sse speaks
 * XHR directly — and so would otherwise open with a token that expires mid-way
 * and never be retried. Resolves null when signed out.
 */
export const ensureFreshAccessToken = async (
  minValiditySeconds = 60
): Promise<string | null> => {
  const tokens = await getAuthTokens();
  if (!tokens?.access_token) return null;

  const remaining = secondsUntilExpiry(tokens.access_token);
  if (remaining !== null && remaining > minValiditySeconds) {
    return tokens.access_token;
  }

  try {
    return await refreshAccessToken();
  } catch {
    // Let the request go out with what we have; its own 401 handling decides.
    return tokens.access_token;
  }
};

axiosInstance.interceptors.request.use(
  (config) => {
    const networkConfig = config as NetworkRequestConfig;
    networkConfig.metadata = {
      requestId: ++requestCounter,
      startedAt: Date.now(),
    };

    console.log(`${NETWORK_LOG_PREFIX} request`, {
      requestId: networkConfig.metadata.requestId,
      method: (networkConfig.method || "GET").toUpperCase(),
      url: buildRequestUrl(networkConfig),
      hasAuth: getAuthAttached(networkConfig),
      params: summarizeValue(networkConfig.params),
      data: summarizeValue(networkConfig.data),
      timeout: networkConfig.timeout,
    });

    return config;
  },
  (error) => {
    console.error(`${NETWORK_LOG_PREFIX} request setup failed`, {
      message: error.message,
    });
    return Promise.reject(error);
  }
);

axiosInstance.interceptors.response.use(
  (response) => {
    const networkConfig = response.config as NetworkRequestConfig;
    console.log(`${NETWORK_LOG_PREFIX} response`, {
      requestId: networkConfig.metadata?.requestId,
      method: (networkConfig.method || "GET").toUpperCase(),
      url: buildRequestUrl(networkConfig),
      status: response.status,
      durationMs: getDurationMs(networkConfig),
      hasAuth: getAuthAttached(networkConfig),
      data: summarizeValue(response.data),
    });

    return response;
  },
  async (error) => {
    const originalRequest = error.config as NetworkRequestConfig | undefined;
    const status = error?.response?.status;
    const authHeader = originalRequest?.headers?.Authorization;
    const canRetryWithRefresh =
      status === 401 &&
      authHeader?.includes("Bearer ") &&
      !originalRequest?._retry;

    if (canRetryWithRefresh) {
      try {
        console.log(`${NETWORK_LOG_PREFIX} attempting token refresh`, {
          requestId: originalRequest?.metadata?.requestId,
          failedStatus: status,
          url: originalRequest ? buildRequestUrl(originalRequest) : undefined,
        });
        const tokens = await getAuthTokens();
        if (!tokens?.refresh_token) {
          return Promise.reject(error);
        }

        const access = await refreshAccessToken();

        console.log(`${NETWORK_LOG_PREFIX} token refresh succeeded`, {
          requestId: originalRequest?.metadata?.requestId,
        });

        if (originalRequest?.headers) {
          originalRequest.headers.Authorization = `Bearer ${access}`;
        }
        if (originalRequest) {
          originalRequest._retry = true;
          return axiosInstance(originalRequest);
        }
      } catch (refreshError) {
        const refreshStatus =
          refreshError instanceof AxiosError
            ? refreshError.response?.status
            : undefined;

        console.error(`${NETWORK_LOG_PREFIX} token refresh failed`, {
          requestId: originalRequest?.metadata?.requestId,
          message:
            refreshError instanceof AxiosError
              ? refreshError.message
              : "Unknown refresh error",
          status: refreshStatus,
          responseData:
            refreshError instanceof AxiosError
              ? sanitizeValue(refreshError.response?.data)
              : undefined,
        });

        // Only a 401/403 means the refresh token itself was rejected and the
        // session is genuinely over. A timeout, a dropped connection or a 5xx
        // says nothing about the token, and signing the user out on those would
        // turn a passing network blip into a forced logout.
        const sessionIsOver = refreshStatus === 401 || refreshStatus === 403;

        if (sessionIsOver && !sessionExpiryNotified) {
          sessionExpiryNotified = true;
          // Why the server ended it ("This device has been signed out." from another device, or just expired) decides the words.
          onSessionExpired?.(
            sessionEndFrom(refreshError instanceof AxiosError ? refreshError.response?.data : undefined)
          );
        }
      }
    }

    // 401s and transport failures are handled by callers; logging either as
    // errors makes expected offline/session recovery look like an app fault.
    const logFailure = status === 401 || !status ? console.log : console.error;
    logFailure(`${NETWORK_LOG_PREFIX} response failed`, {
      requestId: originalRequest?.metadata?.requestId,
      method: (originalRequest?.method || "GET").toUpperCase(),
      url: originalRequest ? buildRequestUrl(originalRequest) : undefined,
      status,
      durationMs: getDurationMs(originalRequest),
      hasAuth: getAuthAttached(originalRequest),
      message: error.message,
      responseData: sanitizeValue(error?.response?.data),
    });

    return Promise.reject(error);
  }
);

// Dev builds only (ENG-426): design fixtures answer a screen's requests with a Figma frame's content while one is on.
// Behind `__DEV__` so release bundles drop the require and never contain the fixtures (README, release safety).
if (__DEV__) require("../dev/design-fixtures/interceptor").installDesignFixtures(axiosInstance);

interface RetryConfig extends AxiosRequestConfig {
  retries?: number;
  retryDelay?: number;
}

export const fetchWithRetry = async (url: string, config: RetryConfig = {}) => {
  const { retries = 3, retryDelay = 1000, ...axiosConfig } = config;

  for (let i = 0; i < retries; i++) {
    try {
      if (i > 0) {
      }

      const response = await axiosInstance({
        url,
        method: axiosConfig.method || "GET",
        ...axiosConfig,
      });

      return response.data;
    } catch (error) {
      if (error instanceof AxiosError) {
        // Don't retry on client errors (4xx)
        if (
          error.response?.status &&
          error.response.status >= 400 &&
          error.response.status < 500
        ) {
          throw error;
        }

        if (i === retries - 1) {
          throw error;
        }

        await new Promise((resolve) => setTimeout(resolve, retryDelay));
        continue;
      }
      throw error;
    }
  }
};

// Helper function to check server availability
export const checkServerConnection = async () => {
  try {
    const response = await axiosInstance.get(GET_CATEGORIES);
    return true;
  } catch (error) {
    return false;
  }
};

export default axiosInstance;
