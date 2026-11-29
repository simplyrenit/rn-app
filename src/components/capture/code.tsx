import { Text } from "@/components/core";
import { radius, space } from "@/lib/design-tokens";
import { useTheme } from "@/lib/theme";
import React from "react";
import { TextInput, View } from "react-native";

/** Codes are six digits (decision A-16). */
export const CODE_LENGTH = 6;

/** Only the digits of what was typed, at most a code's length. */
export const codeDigits = (text: string) => text.replace(/\D/g, "").slice(0, CODE_LENGTH);

/**
 * A code to show the other person: one digit to a box, so it reads across a counter. A screen reader hears the digits
 * one by one.
 *
 * Every box is 56 high, r12, 8 apart, its digit Bold 20/28. The default is the customer's (06 2089:35767 and the other
 * day-of frames): 44 wide and centred, `surfaceMuted` with a 1pt `line`. `variant="shop"` is the shop's (09 2096:27115):
 * the boxes share the full width, white with a 1pt `brandPanelLine`.
 */
export function CodeBoxes({ code, variant }: { code: string; variant?: "shop" }) {
  const { color } = useTheme();
  const digits = codeDigits(code).split("");
  const shop = variant === "shop";
  const light = shop;
  return (
    <View
      accessible
      accessibilityLabel={`Code: ${digits.join(" ")}`}
      style={{ flexDirection: "row", justifyContent: "center", gap: space.sm }}
    >
      {digits.map((digit, index) => (
        <View
          key={index}
          style={{
            flex: 1,
            maxWidth: shop ? undefined : 44,
            height: 56,
            borderRadius: radius.button,
            borderWidth: 1,
            borderColor: light ? color.brandPanelLine : color.line,
            backgroundColor: light ? color.surface : color.surfaceMuted,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text fontSize="text-lg" lineHeight={28} fontWeight="font-bold" style={{ fontVariant: ["tabular-nums"] }}>
            {digit}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** The six boxes' digits, an empty string for each box not yet reached. */
export const codeCells = (value: string): string[] =>
  Array.from({ length: CODE_LENGTH }, (_, index) => codeDigits(value)[index] ?? "");

/** The box the next digit goes in (the last one once the code is whole). */
export const activeCell = (value: string): number => Math.min(codeDigits(value).length, CODE_LENGTH - 1);

/**
 * Typing the other person's code: six boxes and the number pad. `round` empties the boxes (after a wrong try).
 *
 * The boxes are 56 high, r12, 8 apart, white with a 1pt `line` (brand on the box being typed), the digit Bold 20/28: 07
 * (2089:26263, 31299) and 09 (2094:23133) agree. They are at most 44 wide and centred (07); `fill` lets them share the full
 * width (09, 50.33 each across 342). `initialValue` is a design fixture's seed (dev only, `shop/handover.tsx`).
 *
 * One text input holds the whole value and the boxes are drawn from it. It used to be six inputs with focus handed from one to
 * the next, which dropped digits when they arrived fast (typed by a script, pasted, or filled in by iOS from a text message: one
 * change with several characters). Now whatever arrives is cleaned to its digits and cut to six, and a person still types digit
 * by digit and deletes. The input lies invisibly over the boxes, so a tap anywhere on them opens the keyboard.
 */
export function CodeInput({
  onChange,
  round = 0,
  autoFocus = false,
  disabled = false,
  fill = false,
  initialValue,
  error = false,
}: {
  onChange: (code: string) => void;
  round?: number;
  autoFocus?: boolean;
  disabled?: boolean;
  fill?: boolean;
  initialValue?: string;
  /** The last try was refused: every box takes the `dangerStrong` edge until the next digit (07 2089:31397). */
  error?: boolean;
}) {
  const { color } = useTheme();
  const [value, setValue] = React.useState(() => codeDigits(initialValue ?? ""));
  const [focused, setFocused] = React.useState(false);

  // A wrong try empties the boxes. Only a change of `round` does: an effect on [round] also runs on mount, which would
  // wipe a seeded value.
  const lastRound = React.useRef(round);
  React.useEffect(() => {
    if (lastRound.current === round) return;
    lastRound.current = round;
    setValue("");
  }, [round]);

  const change = (text: string) => {
    const next = codeDigits(text);
    setValue(next);
    onChange(next);
  };

  const cells = codeCells(value);
  const active = activeCell(value);

  return (
    <View style={{ alignItems: "center", opacity: disabled ? 0.5 : 1 }}>
      {/* The boxes shrink to fit a narrow card and stay 44 wide (or share the width, `fill`) where there is room. */}
      <View style={{ alignSelf: "stretch", flexDirection: "row", justifyContent: "center", gap: space.sm }}>
        {cells.map((digit, index) => (
          <View
            key={index}
            style={{
              flex: 1,
              maxWidth: fill ? undefined : 44,
              height: 56,
              borderRadius: radius.button,
              borderWidth: 1,
              borderColor: error ? color.dangerStrong : focused && index === active ? color.brand : color.line,
              backgroundColor: color.surface,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text fontSize="text-lg" lineHeight={28} fontWeight="font-bold" style={{ fontVariant: ["tabular-nums"] }}>
              {digit}
            </Text>
          </View>
        ))}
      </View>
      <TextInput
        value={value}
        onChangeText={change}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        editable={!disabled}
        autoFocus={autoFocus}
        keyboardType="number-pad"
        inputMode="numeric"
        // iOS fills the code in from the text message; Android's matching hint.
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        autoCorrect={false}
        // No `maxLength`: a pasted "123 456" is seven characters, and cutting it at six before it is cleaned would lose a digit.
        caretHidden
        selectionColor="transparent"
        accessibilityLabel={`Code, ${CODE_LENGTH} digits`}
        accessibilityValue={{ text: cells.filter(Boolean).join(" ") || "empty" }}
        style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, opacity: 0 }}
      />
    </View>
  );
}
