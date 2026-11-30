import "react-native-gesture-handler";
import "react-native-reanimated";
import React, { useEffect } from "react";
import { Platform, StatusBar, Text, TextInput, View } from "react-native";
import { GlobalProvider } from "@/context/global-context";
import { ListDraftProvider } from "@/context/list-draft-context";
import { AppErrorBoundary } from "@/components/error-boundary";
import Navigation, { TAB_BAR_CONTENT_HEIGHT } from "@/navigation/nav";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import { AutocompleteDropdownContextProvider } from "react-native-autocomplete-dropdown";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import Toast from "react-native-toast-message";
import { ToastBody } from "@/components/core/toast";
import "react-native-get-random-values";
import { AuthProvider } from "@/context/auth-context";
import { QueryClient, QueryClientProvider } from "react-query";
import { IOS_CLIENT_ID, WEB_CLIENT_ID } from "@/lib/config";
import { GoogleSignin } from "@react-native-google-signin/google-signin";


GoogleSignin.configure({
  iosClientId: IOS_CLIENT_ID,
  ...(WEB_CLIENT_ID && {
    webClientId: WEB_CLIENT_ID,
    offlineAccess: true,
  }),
  // scopes: ["https://www.googleapis.com/auth/drive.readonly"], // what API you want to access on behalf of the user, default is email and profile
  // forceCodeForRefreshToken: true, // [Android] related to `serverAuthCode`, read the docs link below *.
  // iosClientId: IOS_CLIENT_ID, // [iOS] if you want to specify the client ID of type iOS (otherwise, it is taken from GoogleService-Info.plist)
});

// Rejects when no native splash is registered for the current view controller,
// which happens routinely in the dev client. There is nothing to prevent in that
// case, so swallow it rather than leaving an unhandled rejection at module scope.
SplashScreen.preventAutoHideAsync().catch(() => {});

// The core `Text` caps Dynamic Type / Android font scale at 1.4x, but raw
// react-native `Text` and every `TextInput` (fields, search bars, OTP boxes)
// scaled without limit. Indian Android phones often ship with "Large" font and
// display size on, and fixed-height fields and rows clipped on those phones
// while looking right on the iPhone the Figma was checked on. Same cap here.
(Text as any).defaultProps = { ...(Text as any).defaultProps, maxFontSizeMultiplier: 1.4 };
(TextInput as any).defaultProps = { ...(TextInput as any).defaultProps, maxFontSizeMultiplier: 1.4 };

// Android draws the status bar opaque white (styles.xml) until the first
// expo-status-bar `<StatusBar>` mounts and flips it translucent, so the safe-area
// top inset jumped from 0 to ~24dp mid-launch and screens shown before a
// Container (Welcome, auth) sat lower than the rest. Start translucent, as every
// Container leaves it, so each screen gets the same inset from the first frame.
if (Platform.OS === "android") {
  StatusBar.setTranslucent(true);
  StatusBar.setBackgroundColor("transparent");
}

// Created once, at module scope. This used to be built in the render body, which
// handed QueryClientProvider a brand new client on every re-render of App and
// discarded the entire query cache with it.
const queryClient = new QueryClient();

export default function App() {
  const [loaded, error] = useFonts({
    "PlusJakartaSans-Regular": require("./assets/fonts/PlusJakartaSans-Regular.ttf"),
    "PlusJakartaSans-Light": require("./assets/fonts/PlusJakartaSans-Light.ttf"),
    "PlusJakartaSans-Medium": require("./assets/fonts/PlusJakartaSans-Medium.ttf"),
    "PlusJakartaSans-SemiBold": require("./assets/fonts/PlusJakartaSans-SemiBold.ttf"),
    "PlusJakartaSans-Bold": require("./assets/fonts/PlusJakartaSans-Bold.ttf"),
  });

  // A font that fails to load must not take the whole app down. This used to
  // `throw error` from an effect, which no error boundary above it can catch, so
  // a font fetch failure was an unrecoverable crash. Returning null instead is no
  // better: `loaded` stays false forever on error, leaving a blank screen with
  // the splash still up. Treat an error as "ready" and fall back to system fonts.
  const ready = loaded || !!error;

  useEffect(() => {
    if (error) {
      console.warn(
        "Custom fonts failed to load; falling back to system fonts",
        error
      );
    }
  }, [error]);

  // The splash is not hidden here: auth is still settling when the fonts are in,
  // and Navigation draws nothing until it has, which showed as a black screen
  // (ENG-477). Navigation hides it once its first screen is up.
  if (!ready) {
    return null;
  }

  return (
    <QueryClientProvider client={queryClient}>
      <GlobalProvider>
        <AuthProvider>
          <ListDraftProvider>
            <AutocompleteDropdownContextProvider>
              <GestureHandlerRootView style={{ flex: 1 }}>
                <SafeAreaProvider>
                  <BottomSheetModalProvider>
                    {/* One boundary for every screen (T-55): a render error shows a plain screen, not a blank page. */}
                    <AppErrorBoundary>
                      <Navigation />
                    </AppErrorBoundary>
                    <AppToast />
                  </BottomSheetModalProvider>
                </SafeAreaProvider>
              </GestureHandlerRootView>
            </AutocompleteDropdownContextProvider>
          </ListDraftProvider>
        </AuthProvider>
      </GlobalProvider>
    </QueryClientProvider>
  );
}

/**
 * Toasts rise from above the tab bar on every phone. A fixed 64pt offset sat on
 * the tab icons (81pt + the home-indicator inset) by a different amount per
 * device. The tab bar's height plus the inset clears it and a one-button bottom
 * bar; a taller bar (pay rent's) still needs a measured `bottomOffset` per call,
 * as the product page passes. With the iOS keyboard up the toast keeps the same
 * clearance above the keys, over a bar riding on them.
 */
function AppToast() {
  const insets = useSafeAreaInsets();
  // @ts-ignore
  return <Toast config={toastConfig} bottomOffset={TAB_BAR_CONTENT_HEIGHT + insets.bottom + 8} keyboardOffset={TAB_BAR_CONTENT_HEIGHT + 8} />;
}

const toastConfig = {
  // Rendered inside the provider tree so it can read the theme.
  customToast: (props: any) => (
    <View style={{ width: "100%", alignItems: "center" }}>
      <ToastBody {...props} />
    </View>
  ),
};
