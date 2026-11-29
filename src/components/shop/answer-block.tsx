import { Button, Text } from "@/components/core";
import React from "react";
import { View } from "react-native";

/**
 * A customer's ask the shop answers, with no card around it: title, body, Decline left of Accept (2093:21659 the
 * time change, 2171:31232 the early return). Both screens keep their own calls; this only draws. No `onAnswer`, no
 * buttons: the ask has ended and is only read.
 */
export function AnswerBlock({
  title,
  body,
  answering,
  onAnswer,
}: {
  title: string;
  body: string;
  answering: "accept" | "decline" | null;
  onAnswer?: (accept: boolean) => void;
}) {
  return (
    <View style={{ gap: 8 }}>
      <Text fontSize="text-md" fontWeight="font-semibold">
        {title}
      </Text>
      <Text fontSize="text-sm" tone="body">
        {body}
      </Text>
      {onAnswer ? (
        <View style={{ flexDirection: "row", gap: 8, paddingTop: 8 }}>
          {/* Equal halves: the frames draw 168/166, a rounding of the same split. */}
          <Button
            size="compact"
            variant="outline"
            loading={answering === "decline"}
            disabled={answering !== null}
            onPress={() => onAnswer(false)}
            style={{ flex: 1 }}
          >
            Decline
          </Button>
          <Button
            size="compact"
            loading={answering === "accept"}
            disabled={answering !== null}
            onPress={() => onAnswer(true)}
            style={{ flex: 1 }}
          >
            Accept
          </Button>
        </View>
      ) : null}
    </View>
  );
}
