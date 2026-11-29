import { Panel } from "@/components/booking/parts";
import { Text } from "@/components/core";
// By path, not the barrel: tests mock the barrel, and these kit pieces are not in their mocks.
import { SectionHeader } from "@/components/core/section-header";
import { StatusPill } from "@/components/core/status-pill";
import { BookingCustomer, paymentRows } from "@/lib/booking";
import { useTheme } from "@/lib/theme";
import React from "react";
import { View } from "react-native";

/**
 * Every payment and refund on a booking with its status (N16). A refund's row
 * carries the amount, where it is going and how many days to expect. Draws
 * nothing when no money has moved and none is due.
 *
 * The 2.1 "Section · Payments" (05 2089:32732, 32824): the kit Section header 8 below the section's top and 12 above
 * the card; each row 12/16, the amount SemiBold 16/24 beside its status as a semantic pill (REVIEW b3-09), the line
 * under it 12/16 at 60%.
 */
export function PaymentsList({
  booking,
  amountWeight = "semibold",
}: {
  booking: BookingCustomer;
  /** ENG-431, opt-in: the booking screen's Payments card draws the amount Bold 16/24 (06 2089:33282); 05 keeps SemiBold. */
  amountWeight?: "semibold" | "bold";
}) {
  const { color } = useTheme();
  const rows = paymentRows(booking);
  if (rows.length === 0) return null;

  return (
    <View style={{ paddingTop: 8, gap: 12 }}>
      <SectionHeader title="Payments" gutter={false} flush />
      <Panel>
        {rows.map((row, index) => (
          <View
            key={row.key}
            accessible
            accessibilityLabel={`${row.title}. ${row.sub}. ${row.status}`}
            style={{
              gap: 2,
              paddingVertical: 12,
              paddingHorizontal: 16,
              borderTopWidth: index === 0 ? 0 : 1,
              borderTopColor: color.line,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Text fontSize="text-md" fontWeight={amountWeight === "bold" ? "font-bold" : "font-semibold"} style={{ flex: 1 }}>
                {row.title}
              </Text>
              <StatusPill label={row.status} tone={row.tone} />
            </View>
            <Text fontSize="text-xs" tone="dim">
              {row.sub}
            </Text>
          </View>
        ))}
      </Panel>
    </View>
  );
}
