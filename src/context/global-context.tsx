import { forgetDates } from "@/lib/cart";
import type { DesignSession } from "@/dev/design-fixtures/session";
import { MyDetailsResponse, cancelMyDetailsRequest, fetchMyDetailsRequest } from "@/lib/my-details";
import {
  getAuthTokens,
  getHasSeenWelcome,
  removeAuthTokens,
  setAuthTokens as sA,
  setHasSeenWelcome as sH,
} from "@/lib/auth-fns";
import {
  GET_CATEGORIES,
  MY_DETAILS_ENDPOINT,
} from "@/lib/config";
import { sessionEndText } from "@/lib/session-end";
import { SignOutReason, endSessionOnServer } from "@/lib/sign-out";
import { authenticateFirebase, signOutFirebase } from "@/lib/firebase";
import axiosInstance, {
  resetSessionExpiryNotice,
  setSessionExpiredHandler,
} from "@/lib/networkUtils";
import {
  AccountType,
  AuthTokens,
  Category,
  MerchantApprovalStatus,
} from "@/lib/types";
import AsyncStorage from "@react-native-async-storage/async-storage";
import axios from "axios";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { AppState, useColorScheme } from "react-native";
import { useQueryClient } from "react-query";

import { toast } from "@/lib/toast";

interface GlobalContextType {
  authTokens: AuthTokens | null;
  setAuthTokens: (tokens: AuthTokens | null) => void;
  loading: boolean;
  isAuthenticated: boolean | undefined;
  hasSeenWelcome: boolean;
  setHasSeenWelcome: (value: boolean) => void;
  logout: (reason?: SignOutReason) => Promise<void>;
  isReportModalVisible: boolean;
  showReportModal: () => void;
  hideReportModal: () => void;
  theme: string;
  setTheme: (theme: string) => void;
  themePreference: string;
  categories: Category[];
  fetchCategories: () => Promise<void>;
  userData: UserData | null;
  updateUserData: (data: Partial<UserData>) => void;
  saveUserDataToStorage: () => Promise<void>;
  loadUserDataFromStorage: () => Promise<void>;
  userDetails: UserDetails | null;
  fetchUserDetails: () => Promise<void>;
  /**
   * The last profile fetch failed, and nothing has replaced it. `userDetails`
   * being null cannot say this on its own: it is also null while the first
   * fetch after sign-in is still in flight.
   */
  userDetailsFailed: boolean;
}

interface UserData {
  email?: string;
  firstName?: string;
  lastName?: string;
  latitude?: number;
  longitude?: number;
}

interface UserDetails {
  username: string;
  firebase_uid: string;
  name: string;
  email: string;
  phone: string;
  image: string;
  business_name: string | null;
  account_type: AccountType;
  merchant_approval_status: MerchantApprovalStatus;
  /** The "Verified business" badge; the merchant's own status comes from the KYC status query. */
  business_verified: boolean;
  /** "Renting for a business" as saved (ENG-352), and whether it applies: never to a merchant. */
  bills_to_business: boolean;
  billing_as_business: boolean;
}

function toUserDetails(details: MyDetailsResponse): UserDetails {
  return {
    username: details.username,
    firebase_uid: details.firebase_uid,
    name: `${details.first_name} ${details.last_name}`,
    email: details.email,
    phone: details.phone || "",
    image: details.image?.image_url || "",
    business_name: details.business_name,
    account_type: details.account_type,
    merchant_approval_status: details.merchant_approval_status,
    business_verified: details.business_verified === true,
    bills_to_business: details.bills_to_business === true,
    billing_as_business: details.billing_as_business === true,
  };
}

// Dev builds only (ENG-424): a design fixture's signed-in session. Behind `__DEV__` so release bundles drop the
// require; there it is always null.
const designSessionNow = (): DesignSession | null =>
  __DEV__ ? require("@/dev/design-fixtures/session").designSession() : null;

/** How long a signed-in boot waits for the account's details before showing the app anyway. */
export const BOOT_DETAILS_WAIT_MS = 4000;

const GlobalContext = createContext<GlobalContextType | undefined>(undefined);

export const GlobalProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [authTokens, setAuthTokensState] = useState<AuthTokens | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState<undefined | boolean>(undefined);
  const [hasSeenWelcome, setHasSeenWelcomeState] = useState(false);
  const [isReportModalVisible, setIsReportModalVisible] = useState(false);
  const systemColorScheme = useColorScheme();
  const [theme, setTheme] = useState<string>("device");
  const [categories, setCategories] = useState<Category[]>([]);
  const [userDetails, setUserDetails] = useState<UserDetails | null>(null);
  const [userDetailsFailed, setUserDetailsFailed] = useState(false);
  const [designSession, setDesignSession] = useState<DesignSession | null>(null);
  useEffect(
    () => (__DEV__ ? require("@/dev/design-fixtures/session").subscribeDesignSession(setDesignSession) : undefined),
    []
  );
  // Any fixture or DevKit on (ENG-440-B): drawn light, see appliedTheme.
  const [designLight, setDesignLight] = useState(false);
  useEffect(
    () => (__DEV__ ? require("@/dev/design-fixtures/session").subscribeDesignLight(setDesignLight) : undefined),
    []
  );

  const [userData, setUserData] = useState<UserData | null>(null);
  const queryClient = useQueryClient();

  const logout = useCallback(async (reason?: SignOutReason) => {
    // A design session (dev only) shows a fixture user over the device's real one: signing out here would end the
    // real user's QA session with their stored token and wipe it from the device. Always null in release.
    if (designSessionNow()) {
      console.warn("[design-fixture] logout ignored in a design session");
      return;
    }
    cancelMyDetailsRequest();
    // First, while the token is still in place: ends this phone's session so it
    // stops ringing (ENG-146). If the call cannot reach the server the tokens are
    // kept aside and it is repeated later; it cannot fail the sign-out.
    await endSessionOnServer(reason);
    try {
      await signOutFirebase();
    } catch (error) {
      console.warn("Unable to sign out of Firebase:", error);
    }
    await removeAuthTokens();
    delete axiosInstance.defaults.headers.Authorization;
    // Nothing read for this account outlives it (ENG-323). Some answers are cached
    // under keys that name no account (`["favorites"]`, `["booking", number]`), and
    // the next one to sign in on this phone was shown them until they were read again.
    // Cleared before the state below, so no screen draws the old answers signed out.
    await queryClient.cancelQueries();
    queryClient.clear();
    // The next account's checkout must not start on this one's dates (cart plan D5).
    forgetDates();
    setAuthTokensState(null);
    setIsAuthenticated(false);
    setHasSeenWelcome(false);
    await AsyncStorage.removeItem("userData");
    setUserData(null);
    setUserDetails(null);
  }, [queryClient]);

  // The axios interceptor cannot reach this context, so hand it the logout it
  // should run when the server rejects a refresh token. Without this the stale
  // tokens stayed in storage: the app still looked signed in while every
  // authenticated request failed, with no way back to the sign-in screen.
  useEffect(() => {
    setSessionExpiredHandler((end) => {
      // One message, once (the interceptor lets only the first of several failing requests through).
      const said = sessionEndText(end);
      toast.error(said.title, { message: said.message });
      void logout("server_ended");
    });

    return () => setSessionExpiredHandler(null);
  }, [logout]);

  useEffect(() => {
    fetchUserDetails();
  }, [authTokens?.access_token, isAuthenticated]);

  // The admin approves a merchant while the app is closed or in the background:
  // read the details again when the app comes to the front (ENG-271).
  useEffect(() => {
    if (!isAuthenticated) return;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void fetchUserDetails();
    });
    return () => subscription.remove();
  }, [authTokens?.access_token, isAuthenticated]);

  const fetchUserDetails = async () => {
    // A design session shows the fixture's user over the real state, which must come back untouched when it ends:
    // a fetch now would write the fixture's user (or its refusal) into it. Read at call time, as callers hold old closures.
    if (designSessionNow()) return;
    if (!isAuthenticated || !authTokens?.access_token) {
      setUserDetails(null);
      setUserDetailsFailed(false);
      return;
    }

    setUserDetailsFailed(false);
    try {
      const details = await getMyDetails();
      setUserDetails(toUserDetails(details));
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        await logout("server_ended");
        return;
      }
      if (!(axios.isAxiosError(error) && !error.response)) {
        console.error("Failed to fetch user details:", error);
      }
      // Not a request logout cancelled: that is not a failure, and the flag
      // would still be set when the next account signs in.
      if (!axios.isCancel(error)) setUserDetailsFailed(true);
    }
  };

  async function getMyDetails() {
    try {
      return await fetchMyDetailsRequest();
    } catch (error) {
      if (
        !(axios.isAxiosError(error) &&
          (error.response?.status === 401 || !error.response))
      ) {
        console.error("Error getting user details:", error);
      }
      throw error;
    }
  }

  const updateUserData = (data: Partial<UserData>) => {
    setUserData((prevData) => ({ ...prevData, ...data }));
  };

  const saveUserDataToStorage = async () => {
    try {
      await AsyncStorage.setItem("authToken", JSON.stringify(userData));
    } catch (error) {
      console.error("Failed to save data", error);
    }
  };

  useEffect(() => {
    const getStoredTheme = async () => {
      const storedTheme = await AsyncStorage.getItem("themePreference");
      if (storedTheme) {
        setTheme(storedTheme);
      }
    };
    getStoredTheme();
  }, []);

  // A design session, any other fixture and DevKit (dev only) draw light, as every Figma frame does, so a phone whose
  // system is dark (Night mode auto after sunset) diffs without its settings being touched. Both null/false in release.
  const appliedTheme = designSession || designLight ? "light" : theme === "device" ? systemColorScheme : theme;
  const updateTheme = async (newTheme: string) => {
    setTheme(newTheme);
    await AsyncStorage.setItem("themePreference", newTheme);
  };

  const fetchCategories = useCallback(async () => {
    try {
      const response = await axiosInstance.get(GET_CATEGORIES);
      setCategories(response.data);
    } catch (error) {
      if (axios.isAxiosError(error) && !error.response) {
        console.log("Categories unavailable while offline");
        return;
      }
      console.error("Failed to fetch categories:", error);
    }
  }, []);

  useEffect(() => {
    const initialize = async () => {
      try {
        const [tokens, seenWelcome] = await Promise.all([
          getAuthTokens(),
          getHasSeenWelcome(),
        ]);

        if (tokens) {
          axiosInstance.defaults.headers.Authorization = `Bearer ${tokens.access_token}`;
          // The splash stays up until this settles (ENG-477), and a slow server
          // would hold it for axios's 30s. After a short wait, open the app as the
          // offline branch below does; the request carries on, and its answer (or
          // a 401's sign-out) lands on whatever screen is showing by then.
          const openAnyway = setTimeout(() => {
            setAuthTokensState((current) => current ?? tokens);
            setIsAuthenticated((current) => current ?? true);
            setHasSeenWelcomeState(seenWelcome);
            setLoading(false);
          }, BOOT_DETAILS_WAIT_MS);
          try {
            const details = await getMyDetails();
            // The app may have opened (openAnyway) and been signed out while this
            // was waiting: stored tokens gone means stay signed out.
            const currentTokens = await getAuthTokens();
            if (!currentTokens) return;
            setAuthTokensState(currentTokens);
            axiosInstance.defaults.headers.Authorization = `Bearer ${currentTokens.access_token}`;
            setUserDetails(toUserDetails(details));
            setIsAuthenticated(true);
            authenticateFirebase(currentTokens.access_token).catch((error) =>
              console.warn("Unable to authenticate Firebase:", error)
            );
          } catch (error) {
            // Only a sign-out cancels this request. Once openAnyway has opened the
            // app one can happen here, and the branch below would sign back in.
            if (axios.isCancel(error)) return;
            if (axios.isAxiosError(error) && error.response?.status === 401) {
              await logout("server_ended");
            } else {
              setAuthTokensState(tokens);
              setIsAuthenticated(true);
            }
          } finally {
            clearTimeout(openAnyway);
          }
        } else {
          delete axiosInstance.defaults.headers.Authorization;
          setIsAuthenticated(false);
        }
        setHasSeenWelcomeState(seenWelcome);
      } catch (error) {
        console.error("Error initializing app:", error);
        // Navigation waits for a definite answer behind the splash, so leaving
        // this undefined kept the logo up for good (ENG-477). Unknown is signed out.
        setIsAuthenticated((current) => current ?? false);
      } finally {
        setLoading(false);
      }
    };

    initialize();
    fetchCategories();
  }, [fetchCategories]);

  const setAuthTokens = useCallback(async (tokens: AuthTokens | null) => {
    if (tokens) {
      await sA(tokens);
      resetSessionExpiryNotice();

      setAuthTokensState(tokens);
      axiosInstance.defaults.headers.Authorization = `Bearer ${tokens.access_token}`;
      setIsAuthenticated(true);
      authenticateFirebase(tokens.access_token).catch((error) =>
        console.warn("Unable to authenticate Firebase:", error)
      );
    } else {
      cancelMyDetailsRequest();
      try {
        await signOutFirebase();
      } catch (error) {
        console.warn("Unable to sign out of Firebase:", error);
      }
      await removeAuthTokens();
      delete axiosInstance.defaults.headers.Authorization;
      setAuthTokensState(null);
      setIsAuthenticated(false);
    }
  }, []);

  const setHasSeenWelcome = useCallback(async (value: boolean) => {
    await sH(value);
    setHasSeenWelcomeState(value);
  }, []);

  const showReportModal = () => setIsReportModalVisible(true);
  const hideReportModal = () => setIsReportModalVisible(false);

  const loadUserDataFromStorage = async () => {
    try {
      const data = await AsyncStorage.getItem("authToken");
      if (data) {
        setUserData(JSON.parse(data));
      }
    } catch (error) {
      console.error("Failed to load data", error);
    }
  };

  useEffect(() => {
    loadUserDataFromStorage();
  }, []);

  const designDetails = useMemo(() => (designSession ? toUserDetails(designSession.user) : null), [designSession]);

  const value: GlobalContextType = {
    authTokens,
    setAuthTokens,
    loading,
    isAuthenticated,
    hasSeenWelcome,
    setHasSeenWelcome,
    logout,
    showReportModal,
    hideReportModal,
    isReportModalVisible,
    theme: appliedTheme!,
    setTheme: updateTheme,
    categories,
    fetchCategories,
    userData,
    updateUserData,
    saveUserDataToStorage,
    loadUserDataFromStorage,
    userDetails,
    fetchUserDetails,
    userDetailsFailed,
    themePreference: theme,
    // The design session only overlays what the context reports: tokens, storage, headers and the real state stay as
    // they are, so ending it restores the previous auth state exactly. A signed-in device keeps its own tokens.
    ...(designSession && {
      authTokens: authTokens ?? designSession.tokens,
      isAuthenticated: true,
      userDetails: designDetails,
      userDetailsFailed: false,
    }),
  };

  return (
    <GlobalContext.Provider value={value}>{children}</GlobalContext.Provider>
  );
};

export const useGlobalContext = () => {
  const context = useContext(GlobalContext);
  if (context === undefined) {
    throw new Error("useGlobalContext must be used within a GlobalProvider");
  }
  return context;
};
