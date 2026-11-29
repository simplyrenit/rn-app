import { density, radius } from "@/lib/design-tokens";
import { useTheme } from "@/lib/theme";
import React, { useState } from "react";
import {
  Platform,
  StyleProp,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
  useWindowDimensions,
} from "react-native";
import { Text } from "./text";

// 2.1 kit Form field (figma/00 2073:14413): a 48pt input, padded 16, 8pt
// between the label, the input and the helper or error line.
const FIELD_HEIGHT = 48;
const FIELD_PADDING = 16;
const FIELD_GAP = 8;
/** The kit draws the focused border 1.5 wide; the resting one is 1. */
const BORDER = 1;
const FOCUS_BORDER = 1.5;
// `grow` (Review's Usage tips: 2083:14692, 2168:31080, 2168:31313 draw it as a 48pt one-line box, Value 24 high at
// y 12). A multiline input top-aligns and lays a line out at 16pt Plus Jakarta's natural 20.16 (hhea 1038 + 222 per
// 1000), so the padding that puts that line's glyphs where the frame's centred 24 line puts them is (48 − 2 − 20.16)/2.
const GROW_LINE = 20.16;
const GROW_PADDING = (FIELD_HEIGHT - 2 * BORDER - GROW_LINE) / 2;
/** Five lines, then the input scrolls. No frame draws a cap; "a sensible max" is the main thread's call. */
const GROW_MAX_LINES = 5;

export function RequiredMark() {
  const { color } = useTheme();
  // One red for one meaning. The asterisk and the validation message under it
  // used to be two different reds — #E50914 (Netflix's) and #EF4444. Both are
  // now the kit's status/danger/strong, the red the Form field error uses.
  // The label's own role, so the nested span keeps its 14/20 line: without one it took the base 24pt leading, and
  // Android grew the label line to 24 (GSTIN, 2097:29097, sat 4pt low).
  return (
    <Text role="fieldLabel" style={{ color: color.dangerStrong }} accessibilityLabel="required">
      {" *"}
    </Text>
  );
}

interface FieldLabelProps {
  label: string;
  required?: boolean;
  /** One line, under the label. Present or absent consistently down a form. */
  hint?: string;
}

export function FieldLabel({ label, required, hint }: FieldLabelProps) {
  return (
    <View style={{ gap: 1, marginBottom: FIELD_GAP }}>
      {/* A label must not outrank the value the customer types into the field
          below it. This was 16pt bold — the same weight and nearly the same
          size as a section heading — over a 16pt helper line, which is how a
          single field group came to cost 146pt of vertical space. */}
      <Text role="fieldLabel">
        {label}
        {required ? <RequiredMark /> : null}
      </Text>
      {hint ? (
        <Text fontSize="text-xs" role="fieldHint">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

interface FieldErrorProps {
  children?: React.ReactNode;
}

/** The kit's error line: 12 Medium in status/danger/strong, 8pt under the input. */
export function FieldError({ children }: FieldErrorProps) {
  const { color } = useTheme();
  if (!children) return null;
  return (
    <Text
      fontSize="text-xs"
      fontWeight="font-medium"
      style={{ color: color.dangerStrong, marginTop: FIELD_GAP }}
      accessibilityLiveRegion="polite"
    >
      {children}
    </Text>
  );
}

/**
 * Kept so its call sites compile; it no longer changes anything. It used to opt
 * the Post form into the 48pt, padded-16, hairline-edged box, and the 2.1 kit
 * made that box every field's. The hairline is a deliberate step below the 3:1
 * control-edge rule (WCAG 1.4.11); the approved kit draws it, so it was accepted
 * app-wide. `inputLine` stays for checkbox and radio controls.
 */
export function FieldFrame({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

interface FieldSurfaceOptions {
  focused?: boolean;
  error?: boolean;
  disabled?: boolean;
  multiline?: boolean;
  /** With `multiline`: start at the one-line 48 and grow with the text (see `GROW_PADDING`). */
  grow?: boolean;
  /** Kept for back-compat; every field is now the kit box (see `FieldFrame`). */
  frame?: boolean;
}

/**
 * The box every field in the app is drawn in.
 *
 * There were three treatments before this: search grew a purple glow ring on
 * focus (a web pattern iOS has never used), post-flow text inputs showed no
 * focus state at all, and the selects sitting beside those inputs carried a
 * filled background while the inputs themselves were transparent — so one
 * screen showed two kinds of field.
 *
 * The settled answer is one filled box on the canvas, and on focus the border
 * turns purple and thickens to the kit's 1.5. No halo, no shadow. The padding
 * gives back the extra half point, so the text inside never moves when the
 * field takes focus. (The kit itself lets the value shift 0.5pt; holding it
 * still is the ENG-426 plan's call.)
 */
export function useFieldSurfaceStyle({
  focused = false,
  error = false,
  disabled = false,
  multiline = false,
  grow = false,
}: FieldSurfaceOptions = {}): ViewStyle {
  const { color } = useTheme();
  // Error outranks focus — the field is still wrong while you are fixing it —
  // so an errored field keeps the kit Error state's 1pt red edge while focused.
  const focusEdge = focused && !error;
  const border = focusEdge ? FOCUS_BORDER : BORDER;
  const inset = border - BORDER;

  const growing = multiline && grow;

  return {
    minHeight: multiline && !growing ? 76 : FIELD_HEIGHT,
    paddingHorizontal: FIELD_PADDING - inset,
    paddingVertical: (growing ? GROW_PADDING : multiline ? 10 : 8) - inset,
    borderRadius: radius.input,
    borderWidth: border,
    // The kit's border/default hairline, not `inputLine` (see `FieldFrame`).
    borderColor: error ? color.dangerStrong : focusEdge ? color.focus : color.line,
    backgroundColor: color.surface,
    opacity: disabled ? 0.5 : 1,
  };
}

interface FieldShellProps extends FieldSurfaceOptions {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * The same box, for a control that is not a `TextInput` — a select, a date
 * chooser, a category picker. Wrap the control's contents in this and it
 * matches the text inputs beside it instead of inventing a fourth look.
 */
export function FieldShell({
  children,
  style,
  ...options
}: FieldShellProps) {
  const surface = useFieldSurfaceStyle(options);
  return (
    <View
      style={[
        surface,
        { flexDirection: "row", alignItems: "center", gap: 8 },
        style,
      ]}
    >
      {children}
    </View>
  );
}

interface TextFieldProps extends TextInputProps {
  label?: string;
  hint?: string;
  required?: boolean;
  error?: string;
  /** The underlying input, for a screen that has to move focus to it (a server-side field error). */
  inputRef?: React.Ref<TextInput>;
  /**
   * With `multiline`: start at the one-line 48 and grow with the text, up to five lines (Review's Usage tips,
   * 2083:14692, 2168:31080, 2168:31313). The empty field's placeholder is drawn as one ellipsised line, as the frames
   * draw it: an input's own placeholder wraps in a multiline field, and the input sizes itself to it, so a long one
   * would open the field two lines tall. Controlled use only (`value`), which decides when it shows.
   */
  grow?: boolean;
}

/**
 * A labelled, typed text input.
 *
 * `textContentType` and `autoComplete` are the two lines that decide whether
 * iCloud Keychain will offer to fill or save a credential; the app shipped one
 * `textContentType` across 78 inputs, so it never did.
 */
export function TextField({
  label,
  hint,
  required,
  error,
  inputRef,
  style,
  multiline,
  grow,
  placeholder,
  onFocus,
  onBlur,
  onContentSizeChange,
  ...props
}: TextFieldProps) {
  const { color } = useTheme();
  const [focused, setFocused] = useState(false);
  const growing = Boolean(multiline && grow);
  // `grow` sets the height from the line count, not from the input's own sizing: Android measures an empty multiline
  // input 56 high (8 over the frames' 48), while its text lays out at one 20-pt line. Android's content size includes
  // the padding, iOS's does not.
  const [lines, setLines] = useState(1);
  // Font scaling is on in the kit, so a line is 20.16 × the system text size; at 1 the box is the frames' 48.
  const line = GROW_LINE * useWindowDimensions().fontScale;
  const growHeight = Math.max(FIELD_HEIGHT, FIELD_HEIGHT - GROW_LINE + Math.min(lines, GROW_MAX_LINES) * line);
  const surface = useFieldSurfaceStyle({
    focused,
    error: Boolean(error),
    multiline,
    grow: growing,
  });

  const input = (
    <TextInput
      ref={inputRef}
      placeholder={growing ? undefined : placeholder}
      // The drawn placeholder below is hidden from the reader, so the input still announces it.
      accessibilityHint={growing ? placeholder : undefined}
      placeholderTextColor={color.placeholder}
      // The kit's Focused state draws a brand caret, not the platform blue.
      selectionColor={color.brand}
      accessibilityLabel={label}
      onFocus={(event) => {
        setFocused(true);
        onFocus?.(event);
      }}
      onBlur={(event) => {
        setFocused(false);
        onBlur?.(event);
      }}
      onContentSizeChange={(event) => {
        if (growing) {
          const text = event.nativeEvent.contentSize.height - (Platform.OS === "android" ? 2 * GROW_PADDING : 0);
          setLines(Math.max(1, Math.round(text / line)));
        }
        onContentSizeChange?.(event);
      }}
      style={[
        surface,
        {
          color: color.text,
          fontFamily: "PlusJakartaSans-Regular",
          fontSize: 16,
          textAlignVertical: multiline ? "top" : "center",
        },
        // Android lays the line out at the font's own 20.16 too, not with its taller font padding (see `GROW_PADDING`).
        growing ? { includeFontPadding: false, height: growHeight } : null,
        style,
      ]}
      multiline={multiline}
      {...props}
    />
  );

  return (
    <View style={{ marginBottom: density.fieldGap }}>
      {label ? <FieldLabel label={label} required={required} /> : null}
      {growing ? (
        <View>
          {input}
          {props.value || !placeholder ? null : (
            // The kit's Value: 16/24 at x 17, y 12 in the 48 box, cut to one line with an ellipsis.
            <View
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{
                position: "absolute",
                top: 12,
                left: FIELD_PADDING + BORDER,
                right: FIELD_PADDING + BORDER,
              }}
            >
              <Text
                fontSize="text-md"
                lineHeight={24}
                numberOfLines={1}
                style={{ color: color.placeholder }}
              >
                {placeholder}
              </Text>
            </View>
          )}
        </View>
      ) : (
        input
      )}
      {/* The kit puts the helper under the input and swaps the error into its
          place, so the field never grows taller when it goes wrong. */}
      {error ? (
        <FieldError>{error}</FieldError>
      ) : hint ? (
        <Text role="fieldHint" style={{ marginTop: FIELD_GAP }}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}
