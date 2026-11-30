import { Notice, TextButton } from "@/components/booking/parts";
import { useAppActive } from "@/components/booking/use-app-active";
import { space } from "@/lib/design-tokens";
import { NavigationRouteContext } from "@react-navigation/native";
import * as ImagePicker from "expo-image-picker";
import React, { useContext, useEffect } from "react";
import { Linking, StyleProp, View, ViewStyle } from "react-native";

/**
 * True when the person has switched the camera off for Renit. A camera that has not been asked for yet is not off: the
 * system asks at the first shot. Settings is where it is switched back on, so the answer is looked at again each time
 * the app comes back to the front.
 */
export function useCameraOff(): boolean {
  const [permission, , refresh] = ImagePicker.useCameraPermissions();
  const active = useAppActive();
  // Dev only (ENG-432, the route-param seed): a design fixture says whether the camera is off (07 2089:25858 draws the
  // notice; no other frame does), because the iOS rig has the camera denied and the Android phone does not. While a
  // design session is on and the fixture says nothing, the camera reads as allowed, so every 06/07/09 fixture diffs
  // the same on both rigs. Read through the context, not `useRoute()`, so the notice still renders outside a
  // navigator. Release builds constant-fold `__DEV__`, so neither is read there.
  const route = useContext(NavigationRouteContext);
  const seeded = __DEV__
    ? ((route?.params as { design?: { camera?: "on" | "off" } } | undefined)?.design?.camera ??
      (require("@/dev/design-fixtures/session").designSession() ? "on" : undefined))
    : undefined;
  useEffect(() => {
    if (active) void refresh();
  }, [active, refresh]);
  if (seeded) return seeded === "off";
  return permission?.status === "denied";
}

/**
 * Said up front on the screens that cannot go on without the camera (the record at handover and return, the photo of a
 * report), with the way to Settings, so nobody finds out only by tapping the shutter (D-25). Draws nothing while the
 * camera is on.
 */
export function CameraOffNotice({ children, style }: { children: string; style?: StyleProp<ViewStyle> }) {
  const off = useCameraOff();
  if (!off) return null;
  return (
    // 07 2089:25858 "camera-off-notice": the warning Notice, 8, then the SemiBold 14/20 "Open Settings" link at the start.
    <View style={[{ gap: space.sm }, style]}>
      <Notice tone="warning" icon="warning">
        {children}
      </Notice>
      <TextButton label="Open Settings" align="start" onPress={() => void Linking.openSettings()} />
    </View>
  );
}
