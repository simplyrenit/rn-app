import { Text } from "@/components/core";
import { useTheme } from "@/lib/theme";
import React from "react";
import { View } from "react-native";
import { CheckCircleIcon } from "react-native-heroicons/outline";

/**
 * What a KYC check covered, one row each (2095:26508 "NEW · Check · …", 20 high, 2 apart): an outline check-circle 16
 * at 70% (the read-only "included" mark, REVIEW fix pass), 6, then the label 14/20 at 70%. Shared with the KYC status
 * screen's validity block (05 2172:31760), which draws the same rows.
 */
export function KycChecks({ checks }: { checks: string[] }) {
  const { color } = useTheme();
  if (checks.length === 0) return null;
  return (
    <View style={{ gap: 2 }}>
      {checks.map((check) => (
        <View key={check} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <CheckCircleIcon size={16} color={color.textBody} />
          <Text tone="body" fontSize="text-sm" style={{ flex: 1 }}>
            {check}
          </Text>
        </View>
      ))}
    </View>
  );
}
