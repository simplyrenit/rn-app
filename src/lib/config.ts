import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Application from "expo-application";

const DEFAULT_GOOGLE_MAP_API_KEY = "AIzaSyC6iyQ9FoahX6rfZhXUvMQGTtXxEH_zgGA";

export const ANDROID_CLIENT_ID =
  "899825999056-1fbjdig0hm74912abpkaba6gcv5d4788.apps.googleusercontent.com";

export const IOS_CLIENT_ID =
  "899825999056-e571k4p5f0tni5n0cv542otq9n274l80.apps.googleusercontent.com";

type AppEnv = "DEV" | "QA" | "PROD";
type RuntimeConfig = {
  apiBaseUrl: string;
  wsBaseUrl: string;
};

const expoEnv = process.env as Record<string, string | undefined>;

const normalizeHost = (value: string) =>
  value
    .trim()
    .replace(/^https?:\/\//, "")
    .replace(/^wss?:\/\//, "")
    .replace(/\/+$/, "");

const getDefaultLocalApiHost = () => {
  if (Platform.OS === "android") {
    return "10.0.2.2:8000";
  }

  return "127.0.0.1:8000";
};

const LOCAL_API_HOST = normalizeHost(
  expoEnv.EXPO_PUBLIC_LOCAL_API_HOST || getDefaultLocalApiHost()
);
const USE_LOCAL_API =
  (expoEnv.EXPO_PUBLIC_USE_LOCAL_API || "").toLowerCase() === "true" ||
  (__DEV__ && !expoEnv.EXPO_PUBLIC_USE_REMOTE_API);
const QA_API_HOST = normalizeHost(
  expoEnv.EXPO_PUBLIC_QA_API_HOST || "qa-api.toratora.site"
);
const PROD_API_HOST = normalizeHost(
  expoEnv.EXPO_PUBLIC_PROD_API_HOST || "api.simplyrenit.com"
);

const RUNTIME_CONFIGS: Record<AppEnv, RuntimeConfig> = {
  DEV: {
    apiBaseUrl: `http://${LOCAL_API_HOST}/api/`,
    wsBaseUrl: `ws://${LOCAL_API_HOST}/ws/chat/`,
  },
  QA: {
    apiBaseUrl: `https://${QA_API_HOST}/api/`,
    wsBaseUrl: `wss://${QA_API_HOST}/ws/chat/`,
  },
  PROD: {
    apiBaseUrl: `https://${PROD_API_HOST}/api/`,
    wsBaseUrl: `wss://${PROD_API_HOST}/ws/chat/`,
  },
};

const REMOTE_FALLBACK_ENV: AppEnv = "PROD";
const APP_ENV_FROM_CONFIG =
  (Constants.expoConfig?.extra?.appEnv as string | undefined) || "";
const APP_ENV_FROM_NATIVE =
  Platform.OS === "android" && Application.applicationId === "com.renit.app.qa"
    ? "QA"
    : "";
const APP_ENV_FROM_ENV = (
  expoEnv.EXPO_PUBLIC_APP_ENV || APP_ENV_FROM_CONFIG || APP_ENV_FROM_NATIVE
).toUpperCase();

const resolveAppEnv = (): AppEnv => {
  if (
    APP_ENV_FROM_ENV === "DEV" ||
    APP_ENV_FROM_ENV === "QA" ||
    APP_ENV_FROM_ENV === "PROD"
  ) {
    if (APP_ENV_FROM_ENV === "DEV" && !USE_LOCAL_API) {
      console.warn(
        `[config] EXPO_PUBLIC_APP_ENV=DEV without EXPO_PUBLIC_USE_LOCAL_API=true. Falling back to ${REMOTE_FALLBACK_ENV}.`
      );
      return REMOTE_FALLBACK_ENV;
    }

    return APP_ENV_FROM_ENV as AppEnv;
  }

  // Local backend sessions are opt-in. Device development defaults to QA so a
  // Debug build cannot accidentally target a backend that is not running here.
  return __DEV__ ? "QA" : REMOTE_FALLBACK_ENV;
};

export const DEV_MODE: AppEnv = resolveAppEnv();

export const WEB_CLIENT_ID =
  DEV_MODE === "QA"
    ? ""
    : "899825999056-rir4k4ci4jaeaikdftuah8l55u3mio89.apps.googleusercontent.com";

const QA_GOOGLE_MAP_API_KEY =
  (Constants.expoConfig?.extra?.googleMapApiKey as string | undefined) ||
  expoEnv.EXPO_PUBLIC_QA_GOOGLE_MAP_API_KEY ||
  "";

export const GOOGLE_MAP_API_KEY =
  DEV_MODE === "QA" ? QA_GOOGLE_MAP_API_KEY : DEFAULT_GOOGLE_MAP_API_KEY;

const runtimeConfig = RUNTIME_CONFIGS[DEV_MODE];
export const SERVERURL = runtimeConfig.apiBaseUrl;
export const SOCKET_URL = runtimeConfig.wsBaseUrl;

export const GET_TOP_EXPERIENCE = SERVERURL + "top-experiences/";

export const GET_TOP_PICKS = SERVERURL + "top-rated-experiences/";

export const GET_POPULAR_PRODUCTS_NEAR_YOU =
  SERVERURL + "popular-products-in-area/";

export const GET_FAVORITES = SERVERURL + "favorites/";

export const GET_CATEGORIES = SERVERURL + "category/";

/** ENG-451: what a shop is offered when it says what comes with a listing of this sub-category (public). */
export const categoryChecklistUrl = (id: number) => `${GET_CATEGORIES}${id}/checklist/`;

export const OTP = SERVERURL + "otp/";

export const SIGN_UP = SERVERURL + "signup/";

export const LOGIN = SERVERURL + "login/";

export const PHONE_LOGIN = SERVERURL + "phone-login/";

export const POST_MY_PRODUCTS = SERVERURL + "my/products/";

export const GENERATE_SIGNED_URLS = SERVERURL + "generate-presigned-urls/";

export const GOOGLE_SIGN_IN_ENDPOINT = SERVERURL + "google-login/";

export const APPLE_SIGN_IN_ENDPOINT = SERVERURL + "apple-login/";

export const MY_PRODUCTS_ENDPOINT = SERVERURL + "my/products/";

export const REPORT_PROBLEM_ENDPOINT = SERVERURL + "platform-feedback/";

export const MY_ADDRESSES_ENDPOINT = SERVERURL + "my/addresses/";

export const MY_PRODUCT_DETAILS_ENDPOINT = SERVERURL + "my/products/";

export const MY_DETAILS_ENDPOINT = SERVERURL + "users/me/";
export const REQUEST_MERCHANT_REVIEW_ENDPOINT =
  SERVERURL + "users/me/request-merchant-review/";

export const UPDATE_MY_DETAILS_ENDPOINT = SERVERURL + "users/";
export const USER_REPORT_ENDPOINT = SERVERURL + "users/";

export const DELETE_MY_ACCOUNT_ENDPOINT = SERVERURL + "users/";

export const NOTIFICATIONS_ENDPOINT = SERVERURL + "notification/";
export const REGISTER_PUSH_TOKEN_ENDPOINT = SERVERURL + "register-push-token/";
export const FIREBASE_TOKEN_ENDPOINT = SERVERURL + "chat/firebase-token/";

export const ALL_PRODUCTS = SERVERURL + "product-title/";

export const SEARCH_PRODUCTS = SERVERURL + "search/";

/** Spec filters with counts for a search narrowed to one sub-category (ENG-31). */
export const SEARCH_SPEC_FILTERS = SERVERURL + "search/filters/";

export const GET_PRODUCT_DETAILS = SERVERURL + "products/";

export const OWNER_DETAILS = SERVERURL + "owner-details/";

export const REVIEW_STATS = SERVERURL + "product-review-stats/";

export const GET_REVIEWS = SERVERURL + "product-review/";

export const SIMILAR_PRODUCTS = SERVERURL + "similar-products/";

export const PRODUCTS_BY_OWNER = SERVERURL + "products/by-owner/";

export const OWNER_REVIEWS = SERVERURL + "owner-ratings/reviews/";

export const AVAILABILITY = SERVERURL + "availability/";

export const WRITE_REVIEW = SERVERURL + "write-review/";

export const GET_REFRESH_TOKEN = SERVERURL + "token/refresh/";

// ENG-10 photo-first listing flow (IMPLEMENTATION.md §4.6, §5.4, §6).
export const LISTING_EXTRACTION_STREAM = SERVERURL + "listing-extractions/stream/";

export const LISTING_EXTRACTION = SERVERURL + "listing-extractions/";

// ENG-34: the sub-category's specs, asked for apart from the stream.
export const LISTING_EXTRACTION_SPECS = SERVERURL + "listing-extractions/specs/";

export const DEPOSIT_RULES = SERVERURL + "deposit-rules/";

export const EVENTS = SERVERURL + "events/";

// Merchant verification (ENG-12). The app talks only to rn-api, never to the KYC service.
export const KYC_START_ENDPOINT = SERVERURL + "kyc/merchant/start/";
export const KYC_RESUME_ENDPOINT = SERVERURL + "kyc/merchant/resume/";
export const KYC_WITHDRAW_ENDPOINT = SERVERURL + "kyc/merchant/withdraw/";
export const KYC_STATUS_ENDPOINT = SERVERURL + "kyc/merchant/status/";
export const KYC_DRIVING_LICENCE_ENDPOINT = SERVERURL + "kyc/merchant/driving-licence/";
/** The GSTIN a business customer bills bookings to (ENG-352): GET, POST {gstin}, DELETE. */
export const BUSINESS_GSTIN_ENDPOINT = SERVERURL + "business/gstin/";
// Where the verification browser hands back to the app. The scheme is `renit` in every build.
export const KYC_RETURN_URL = "renit://kyc/return";
// Order execution (ENG-94). Paths are API-CONTRACT.md's; every one ends in "/".
export const TERMS_ENDPOINT = SERVERURL + "terms/";

export const TERMS_ACCEPT_ENDPOINT = SERVERURL + "terms/accept/";

export const BANK_ACCOUNT_ENDPOINT = SERVERURL + "shop/bank-account/";

export const BANK_ACCOUNT_VERIFY_ENDPOINT = SERVERURL + "shop/bank-account/verify/";

/** The code step before a bank account is added or changed (T-10). */
export const ACCESS_UNLOCK_ENDPOINT = SERVERURL + "access/unlock/";

export const SHOP_ENDPOINT = SERVERURL + "shop/";

export const SHOP_CONFIRM_ADDRESS_ENDPOINT = SERVERURL + "shop/confirm-address/";

export const SHOP_OPEN_ENDPOINT = SERVERURL + "shop/open/";

export const SHOP_DELIVERY_EXAMPLE_ENDPOINT = SERVERURL + "shop/delivery-example/";
/** The PIN code areas around the shop (ENG-284): `?km=`, owner only. */
export const SHOP_PINCODES_ENDPOINT = SERVERURL + "shop/pincodes/";

export const ACCESS_DEVICES_ENDPOINT = SERVERURL + "access/devices/";

/** The customer's bookings: quote, Book now, and each booking's own actions (OE-C). */
export const BOOKINGS_ENDPOINT = SERVERURL + "bookings/";

/** The customer's cart (cart plan §5.3): `GET` the cart, `PUT`/`DELETE` `lines/{product}/`. */
export const CART_ENDPOINT = SERVERURL + "cart/";

/** Get help: the desk's hours and the caller's own requests (`GET`), and a new request (`POST`) (OE-L). */
export const HELP_ENDPOINT = SERVERURL + "help/";

/** Claims: a claim, its one reply, and the list (OE-K). A fault or a damage report is a booking action, under `BOOKINGS_ENDPOINT`. */
export const CLAIMS_ENDPOINT = SERVERURL + "claims/";

/** `{payment_id}/confirm/`: what the app asks after the pay page (OE-D). */
export const PAYMENTS_ENDPOINT = SERVERURL + "payments/";

/** The shop's side of a booking: live ring, accept, refuse, bookings, today, blocks (OE-F). */
export const SHOP_LIVE_ENDPOINT = SERVERURL + "shop/live/";

export const SHOP_BOOKINGS_ENDPOINT = SERVERURL + "shop/bookings/";

export const SHOP_TODAY_ENDPOINT = SERVERURL + "shop/today/";

export const SHOP_BLOCKS_ENDPOINT = SERVERURL + "shop/blocks/";

export const SHOP_PRODUCTS_ENDPOINT = SERVERURL + "shop/products/";

/** The shop's drafts: the summary, the ones that need photos (OE-G1, OE-G2). */
export const SHOP_DRAFTS_ENDPOINT = SERVERURL + "shop/drafts/";

/**
 * Chat between customer and owner is off at launch (decision T-01, ENG-177). The
 * Rentals tab has the Chat tab's place, and "Chat with owner" on the product
 * page and on the owner profile are not drawn. Nothing was deleted: the chat
 * screens, routes, Firestore data and notifications are all still here, and
 * `true` puts the entry points back.
 */
export const CHAT_ENABLED = false;
