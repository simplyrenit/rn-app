import { Text } from "@/components/core";
import { CourierRider, riderContact } from "@/lib/delivery";
import { telUrl } from "@/lib/day-of";
import { radius } from "@/lib/design-tokens";
import { useTheme } from "@/lib/theme";
import { toast } from "@/lib/toast";
import React from "react";
import { Linking, TouchableOpacity, View } from "react-native";
import { MapPinIcon, PhoneIcon } from "react-native-heroicons/outline";

// NEW · Rider row (06 2114:30685 / 2114:30697): a 40 row of the rider's name and vehicle, two 40 discs 12 apart, and a
// caption 8 below. The discs are 40 for the drawing and 44 to the finger (hitSlop 2).
const DISC = 40;
const SLOP = { top: 2, bottom: 2, left: 2, right: 2 };

/**
 * The rider on the leg, in one row (REVIEW "beyond the current app": rider contact collapsed into one row on the
 * delivery screens). `call` is what the phone disc dials, so the caller decides whose phone that is (plan Decision 2);
 * `caption` is the line under the row, about the number the disc dials (none when it dials nothing). Drawn while the server offers a call or a tracking page, as RiderContact was;
 * with no rider name the row is titled "Your rider".
 */
export function RiderRow({
  rider,
  call,
  caption,
}: {
  rider: CourierRider | null | undefined;
  call: { label: string; number: string | null } | null;
  caption?: string | null;
}) {
  const { color } = useTheme();
  const contact = riderContact(rider);
  if (!contact) return null;
  const { trackUrl } = contact;
  const vehicle = [rider?.vehicle, rider?.plate].filter(Boolean).join(" ");

  const dial = () => {
    if (!call?.number) return;
    void Linking.openURL(telUrl(call.number)).catch(() =>
      toast.error("The call could not be started", { message: "Check that this phone can make calls." })
    );
  };
  const track = () => {
    if (!trackUrl) return;
    void Linking.openURL(trackUrl).catch(() => toast.error("The tracking page could not be opened"));
  };
  const disc = { width: DISC, height: DISC, borderRadius: radius.full, backgroundColor: color.brandPanel, alignItems: "center", justifyContent: "center" } as const;

  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: DISC }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text fontSize="text-md" lineHeight={20} fontWeight="font-semibold">
            {rider?.name || "Your rider"}
          </Text>
          {vehicle ? (
            <Text fontSize="text-xs" lineHeight={15} tone="dim">
              {vehicle}
            </Text>
          ) : null}
        </View>
        {call ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={call.label}
            accessibilityState={{ disabled: !call.number }}
            disabled={!call.number}
            activeOpacity={0.7}
            hitSlop={SLOP}
            onPress={dial}
            style={[disc, { opacity: call.number ? 1 : 0.6 }]}
          >
            <PhoneIcon size={20} color={color.brandText} strokeWidth={1.5} />
          </TouchableOpacity>
        ) : null}
        {trackUrl ? (
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Track rider" activeOpacity={0.7} hitSlop={SLOP} onPress={track} style={disc}>
            <MapPinIcon size={20} color={color.brandText} strokeWidth={1.5} />
          </TouchableOpacity>
        ) : null}
      </View>
      {caption ? (
        <Text fontSize="text-xs" lineHeight={15} tone="dim">
          {caption}
        </Text>
      ) : null}
    </View>
  );
}
