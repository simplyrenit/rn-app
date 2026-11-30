import { EmptyState, Skeleton, Text } from "@/components/core";
// By path, not the barrel: tests mock the barrel, and these two are new kit
// pieces the mocks do not carry.
import { BottomBar as KitBottomBar } from "@/components/core/bottom-bar";
import { StatusPill } from "@/components/core/status-pill";
import { apiError } from "@/lib/api-error";
import { tapFeedback } from "@/lib/haptics";
import { useKeyboardInset } from "@/lib/use-keyboard-inset";
import { MIN_TOUCH_TARGET, SCREEN_GUTTER, radius, space } from "@/lib/design-tokens";
import { useTheme } from "@/lib/theme";
import { Image } from "expo-image";
import React from "react";
import { StyleProp, TouchableOpacity, View, ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  CameraIcon,
  CheckCircleIcon,
  ClockIcon,
  ExclamationTriangleIcon,
  InformationCircleIcon,
} from "react-native-heroicons/outline";
import { CheckIcon } from "react-native-heroicons/solid";
import { CheckIcon as TickIcon } from "react-native-heroicons/outline";

/**
 * The small pieces every booking screen is built from (BK-01 to BK-12): the
 * hairline card, the photo-and-three-lines summary, a line of money, a tinted
 * note, the pinned bottom bar and the loading and failed states. One file, so
 * the price screen, the wait and the booking screen cannot drift apart.
 */

/** The frames' card: a hairline, r12 (every 2.1 Summary card, Price panel and Payments card), the surface. */
export function Panel({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const { color } = useTheme();
  return (
    <View
      style={[
        {
          borderWidth: 1,
          borderColor: color.line,
          borderRadius: 12,
          backgroundColor: color.surface,
          overflow: "hidden",
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/**
 * A row that is ticked by tapping anywhere on it, in a Panel: the capture's "What's included" and the listing's "What
 * comes with it" (ENG-454). `trailing` sits at the row's end (a custom item's remove mark).
 *
 * `variant="shop"` (ENG-434, 09 2095:24071 / 2168:30910, the shop's checklist): no Panel and no side padding, rows 48
 * (p12/0, gap 12, a 1pt `line` above all but the first), a 24 r6 box (brand with a white outline tick 16 when ticked, a
 * 1.5 `textDim` stroke when not), the box and the text top-aligned, label Medium 16/24, sub 14/20 at 70%. The default
 * is 07's (2089:26132): rows p14/16, gap 12, a round 24 box (brand with a white outline tick 14 at stroke 2.5 when
 * ticked, a 1.5 `inputLine` stroke when not), centred with the text.
 */
export function TickRow({
  label,
  sub,
  ticked,
  first,
  onPress,
  trailing,
  accessibilityHint,
  accessibilityLabel,
  variant,
}: {
  label: string;
  sub?: string;
  ticked: boolean;
  first: boolean;
  onPress: () => void;
  trailing?: React.ReactNode;
  accessibilityHint?: string;
  /** Replaces the label read out (default: the label, then the sub): a basket names the item a part belongs to. */
  accessibilityLabel?: string;
  variant?: "shop";
}) {
  const { color } = useTheme();
  const shop = variant === "shop";
  return (
    <TouchableOpacity
      accessibilityRole="checkbox"
      accessibilityState={{ checked: ticked }}
      accessibilityLabel={accessibilityLabel ?? (sub ? `${label}. ${sub}` : label)}
      accessibilityHint={accessibilityHint}
      activeOpacity={0.7}
      onPress={() => {
        tapFeedback();
        onPress();
      }}
      style={
        shop
          ? {
              flexDirection: "row",
              alignItems: "flex-start",
              gap: 12,
              minHeight: 48,
              paddingVertical: 12,
              borderTopWidth: first ? 0 : 1,
              borderTopColor: color.line,
            }
          : {
              // 07 2089:26132 "Tick row": p14/16, gap 12, a 24 label, so 52 plus the 1pt divider (the only frames that
              // draw this look; the shop's is `variant="shop"`).
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              minHeight: MIN_TOUCH_TARGET + 8,
              paddingHorizontal: 16,
              paddingVertical: 14,
              borderTopWidth: first ? 0 : 1,
              borderTopColor: color.line,
            }
      }
    >
      <View
        style={{
          width: 24,
          height: 24,
          borderRadius: shop ? 6 : radius.full,
          borderWidth: ticked ? 0 : 1.5,
          borderColor: shop ? color.textDim : color.inputLine,
          backgroundColor: ticked ? color.brand : shop ? color.surface : "transparent",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {ticked ? shop ? <TickIcon size={16} color={color.onBrand} /> : <TickIcon size={14} strokeWidth={2.5} color={color.onBrand} /> : null}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text fontSize="text-md" fontWeight={shop ? "font-medium" : undefined}>
          {label}
        </Text>
        {sub ? (
          <Text fontSize="text-sm" tone="body">
            {sub}
          </Text>
        ) : null}
      </View>
      {trailing}
    </TouchableOpacity>
  );
}

export const THUMB = 56;

/**
 * The product's photo, or the frames' grey tile with a camera when there is none. `more`: a booking's other items, "+2",
 * in the corner (cart plan §3.7, CT-30a).
 */
export function Thumb({
  uri,
  more,
  size = THUMB,
  inset = 0,
}: {
  uri?: string | null;
  more?: string | null;
  /** The cart's lines (2089:26744, 28848) and the Summary card (2089:26998, 2093:21585) draw it at 64; the other booking screens keep 56. */
  size?: number;
  /** ENG-431: the Rental card's thumb (06 2089:30076) is a `surfaceMuted` r8 tile with the photo `inset` in from each side (64 → 52). */
  inset?: number;
}) {
  const { color } = useTheme();
  const box = { width: size, height: size, borderRadius: 8 } as const;
  const inner = { width: size - 2 * inset, height: size - 2 * inset } as const;
  const photo = uri ? (
    inset ? (
      <View style={[box, { backgroundColor: color.surfaceMuted, alignItems: "center", justifyContent: "center" }]}>
        <Image source={{ uri }} style={inner} contentFit="cover" transition={150} accessible={false} />
      </View>
    ) : (
      <Image source={{ uri }} style={box} contentFit="cover" transition={150} accessible={false} />
    )
  ) : (
    <View style={[box, { backgroundColor: color.skeleton, alignItems: "center", justifyContent: "center" }]}>
      <CameraIcon size={24} color={color.textDim} />
    </View>
  );
  if (!more) return photo;
  // 06 2089:30076 "More badge (+N items)": solid black r999, 2/6 padding, SemiBold 12/16 white, 4 from the right and 2
  // from the bottom. Only the Rentals card and the booking screen's summary pass `more` (both ENG-431's).
  // Sized to the thumb: in a stretching row (the Summary card) a bare wrapper grows to the row's height and the badge
  // would sit under the photo.
  return (
    <View style={{ width: size, height: size }}>
      {photo}
      <View
        style={{
          position: "absolute",
          right: 4,
          bottom: 2,
          paddingHorizontal: 6,
          paddingVertical: 2,
          borderRadius: radius.full,
          backgroundColor: "#000000",
        }}
      >
        <Text fontSize="text-xs" lineHeight={16} fontWeight="font-semibold" tone="onPhoto">
          {more}
        </Text>
      </View>
    </View>
  );
}

/**
 * What is being booked: the photo, the name, and up to two quiet lines (the
 * dates, how it changes hands). `footer` sits under a hairline: the ₹99 on the
 * confirming screen, the shop's place on the booking screen.
 *
 * ENG-431 opt-ins (defaults unchanged; they draw 05 confirming, pay-booking-amount, review-and-book and 08):
 * - `lineTone="default"`: the lines at 100% (06 Rental card, 2089:30076).
 * - `footerTone="brand"`: the Rental card's "Next step" strip, `brandPanel` with no hairline, padded 10/16.
 * - `footerPadding`: the booking screen's "Where" footer pads 16 (06 2089:33282); the default stays `space.md`.
 * - `thumbInset`: passed to `Thumb inset`.
 */
export function SummaryCard({
  title,
  image,
  more,
  lines,
  right,
  footer,
  lineTone = "body",
  footerTone = "plain",
  footerPadding = space.md,
  thumbInset,
}: {
  title: string;
  image?: string | null;
  /** A booking's other items on the photo: "+2". */
  more?: string | null;
  lines: (string | null | undefined)[];
  /** Beside the title: the stage pill on the Rentals tab. */
  right?: React.ReactNode;
  footer?: React.ReactNode;
  lineTone?: "body" | "default";
  footerTone?: "plain" | "brand";
  footerPadding?: number;
  thumbInset?: number;
}) {
  const { color } = useTheme();
  return (
    <Panel>
      {/* Every 2.1 Summary card (05, 06, 08): padding 16, a 64 thumb, 12 to the text, SemiBold 16/24 title. */}
      <View style={{ flexDirection: "row", gap: 12, padding: 16 }}>
        <Thumb uri={image} more={more} size={64} inset={thumbInset} />
        <View style={{ flex: 1, gap: 2 }}>
          {/* Top-aligned: a two-line title keeps the pill on its first line (06 2089:30076, PS5 with FIFA + 1 more). */}
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: space.sm }}>
            <Text fontSize="text-md" fontWeight="font-semibold" numberOfLines={2} style={{ flex: 1 }}>
              {title}
            </Text>
            {right}
          </View>
          {lines.filter(Boolean).map((line) => (
            <Text key={line} fontSize="text-sm" tone={lineTone}>
              {line}
            </Text>
          ))}
        </View>
      </View>
      {footer ? (
        footerTone === "brand" ? (
          <View style={{ backgroundColor: color.brandPanel, paddingVertical: 10, paddingHorizontal: 16 }}>{footer}</View>
        ) : (
          <View style={{ borderTopWidth: 1, borderTopColor: color.line, padding: footerPadding }}>{footer}</View>
        )
      ) : null}
    </Panel>
  );
}

/**
 * The kit Price row (figma/00 2074:14416): a label on the left at 70% and an amount on the right, both 14. `struck` is
 * drawn crossed out before it, and the amount then reads as a saving (green) unless `amountTone` says otherwise: a price
 * that went up (CT-23a) is `default`. `note` is a small line under it (ENG-343: the GST in it).
 *
 * `total` is the kit's Total row: 16 Bold both sides, under its own hairline. `bold` is the older emphasis, kept so its
 * screens (which draw their own divider) do not get a second one: the Total type without the hairline.
 */
export function MoneyLine({
  label,
  amount,
  struck,
  bold = false,
  total = false,
  amountTone,
  note,
}: {
  label: string;
  amount: string;
  struck?: string;
  bold?: boolean;
  total?: boolean;
  amountTone?: "success" | "default";
  note?: string;
}) {
  const { color } = useTheme();
  const said = struck ? `${label}: ${amount}, instead of ${struck}` : `${label}: ${amount}`;
  const strong = bold || total;
  const size = strong ? "text-md" : "text-sm";
  return (
    <View
      accessible
      accessibilityLabel={note ? `${said}. ${note}` : said}
      style={[{ gap: 2 }, total && { borderTopWidth: 1, borderTopColor: color.line, paddingTop: 12 }]}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Text
          fontSize={size}
          fontWeight={strong ? "font-bold" : "font-normal"}
          tone={strong ? "default" : "body"}
          style={{ flex: 1 }}
        >
          {label}
        </Text>
        {/* The 2.1 Price row's Value is one text, "₹59 ₹0" (05 2089:27091): the struck amount sits a space before. */}
        <Text
          fontSize={size}
          fontWeight={strong ? "font-bold" : "font-semibold"}
          tone={amountTone ?? (struck ? "success" : "default")}
        >
          {struck ? (
            <>
              <Text fontSize={size} tone="dim" style={{ textDecorationLine: "line-through" }}>
                {struck}
              </Text>{" "}
            </>
          ) : null}
          {amount}
        </Text>
      </View>
      {note ? (
        // Every 2.1 "Includes GST" note is 12/16 at 60% (05 2089:27091 and the other price panels).
        <Text fontSize="text-xs" tone="dim">
          {note}
        </Text>
      ) : null}
    </View>
  );
}

type NoticeTone = "info" | "warning" | "brand" | "danger" | "success" | "neutral";

/**
 * The kit Notice card (figma/00 2074:14388): a tinted note with an icon in the tone's colour — the deposit note, the
 * closed shop, a thing in the way. `danger` with a `title` is an alert that costs the rental (ENG-282: a month overdue).
 * The title is black over the words at 70%; the tint and the icon carry the tone. `brand` is a pre-kit tone and draws as
 * `info`: the kit has no purple notice. Without `icon` the glyph follows the tone, as the kit draws it.
 */
export function Notice({
  tone = "info",
  icon,
  title,
  children,
  action,
}: {
  tone?: NoticeTone;
  icon?: "info" | "clock" | "warning" | "check";
  title?: string;
  children: React.ReactNode;
  /**
   * ENG-440: a link line under the body, in the text column and 4 under it like the title above (12 2097:29504 "Notice ·
   * Every area is off" Link). Its own element, not nested in the body Text, so it sits on its own 20 line.
   */
  action?: React.ReactNode;
}) {
  const { color } = useTheme();
  const kitTone = tone === "brand" ? "info" : tone;
  const tint = {
    info: { bg: color.infoWash, fg: color.info },
    warning: { bg: color.warningWash, fg: color.warning },
    danger: { bg: color.dangerWash, fg: color.danger },
    // G10: money coming back (cart CT-29b, CT-47a).
    success: { bg: color.successWash, fg: color.success },
    // ENG-429: a fact with no tone to it, "This owner is not taking bookings right now" (04 2089:22597): the
    // surface-muted card with the glyph at 70%.
    neutral: { bg: color.surfaceMuted, fg: color.textBody },
  }[kitTone];
  const glyph = icon ?? { info: "info", warning: "warning", danger: "warning", success: "check", neutral: "info" }[kitTone];
  const Icon =
    glyph === "clock"
      ? ClockIcon
      : glyph === "warning"
        ? ExclamationTriangleIcon
        : glyph === "check"
          ? CheckCircleIcon
          : InformationCircleIcon;
  return (
    <View
      style={{
        alignSelf: "stretch",
        flexDirection: "row",
        gap: 12,
        padding: 16,
        borderRadius: 12, // kit Notice card r12, no border
        backgroundColor: tint.bg,
      }}
    >
      <Icon size={20} color={tint.fg} />
      <View style={{ flex: 1, gap: 4 }}>
        {title ? (
          <Text fontSize="text-sm" fontWeight="font-semibold">
            {title}
          </Text>
        ) : null}
        <Text fontSize="text-sm" tone="body">
          {children}
        </Text>
        {action}
      </View>
    </View>
  );
}

type PillTone = "brand" | "success" | "warning" | "danger" | "neutral";

/**
 * A stage on a card: "Confirmed", "Ready", "Asking the owner". Drawn by the kit `StatusPill`. The kit has no brand
 * pill, so the legacy `brand` tone falls back to `info` (blue, the fix pass's "Out"); the per-label remaps belong to the
 * flow stories (ENG-431, ENG-433).
 */
export function Pill({ label, tone }: { label: string; tone: PillTone }) {
  return <StatusPill label={label} tone={tone === "brand" ? "info" : tone} />;
}

/**
 * A quiet action written as words: "Cancel request · ₹99 comes back", "No thanks, refund my ₹99". The 2.1 text link
 * (05 2089:24858, 32732): SemiBold 14/20 in its 20pt line, the 44pt target made up in hitSlop; `danger` is the kit's
 * dangerStrong. `align="start"` is the left-aligned body link (KYC status). `loading` holds it, still, at 60% (no
 * spinner in any frame).
 */
export function TextButton({
  label,
  onPress,
  tone = "brand",
  disabled = false,
  align = "center",
  loading = false,
  accessibilityHint,
  size = "inline",
}: {
  label: string;
  onPress: () => void;
  tone?: "brand" | "danger";
  disabled?: boolean;
  align?: "center" | "start";
  loading?: boolean;
  accessibilityHint?: string;
  /**
   * `bar` (ENG-431): the kit Bottom bar's Tertiary link, Bold 14/21 in its own 44 box with no hitSlop ("Cancel booking",
   * "Cancel · ₹99 back", 06 2089:33096 and 33177). The default `inline` is the 05 link above.
   */
  size?: "inline" | "bar";
}) {
  const { color } = useTheme();
  const held = disabled || loading;
  const bar = size === "bar";
  const ink = held ? color.textDim : tone === "danger" ? color.dangerStrong : color.brandText;
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityState={{ disabled: held, busy: loading }}
      accessibilityHint={accessibilityHint}
      activeOpacity={0.6}
      disabled={held}
      onPress={onPress}
      hitSlop={bar ? undefined : { top: 12, bottom: 12 }}
      // Centred on both axes: in a row parent (basket-record's Retry and Take) "stretch" grows the button to the row's
      // height, and the label would otherwise sit at its top.
      style={{
        alignSelf: align === "start" ? "flex-start" : "stretch",
        alignItems: align === "start" ? "flex-start" : "center",
        justifyContent: "center",
        minHeight: bar ? MIN_TOUCH_TARGET : undefined,
      }}
    >
      <Text
        fontSize="text-sm"
        lineHeight={bar ? 21 : 20}
        fontWeight={bar ? "font-bold" : "font-semibold"}
        style={{ color: ink, textAlign: align === "start" ? "left" : "center" }}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

/**
 * The bar pinned under a booking screen's scroll. The kit `BottomBar` draws it — hairline, padding, home-indicator and
 * keyboard insets — with these children in its content strip. The inner column keeps the 8pt between stacked children
 * (a button over a text link) that this bar always had, whatever the kit bar does with its own strip.
 *
 * ENG-431 opt-ins (the default is unchanged):
 * - `smallPrint`: the frames' "Bottom bar · small print" strip, drawn **above** the bar and carrying the bar's hairline:
 *   12 under the hairline (the words start 13 from the strip's top), 24 at the sides, 12/16 at 60%, centred (06 2089:33096,
 *   33177, 36971, 37117, 37174, 2090:20802).
 * - `layout="cta-text"`: the kit CTA+Text geometry for a primary over a 44 link (`TextButton size="bar"`): 16 above, 4
 *   between, 4 below the link, as 33096/33177 draw it.
 */
export function BottomBar({
  children,
  smallPrint,
  layout,
}: {
  children: React.ReactNode;
  smallPrint?: React.ReactNode;
  layout?: "cta-text";
}) {
  const { color } = useTheme();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardInset();
  const link = layout === "cta-text";
  const bar = (
    <KitBottomBar
      style={[
        smallPrint ? { borderTopWidth: 0 } : null,
        link ? { paddingBottom: 4 + (keyboard ? 0 : insets.bottom) } : null,
      ]}
    >
      <View style={{ gap: link ? 4 : space.sm }}>{children}</View>
    </KitBottomBar>
  );
  if (!smallPrint) return bar;
  return (
    <View>
      <View
        style={{
          borderTopWidth: 1,
          borderTopColor: color.line,
          backgroundColor: color.canvas,
          paddingTop: 12,
          paddingHorizontal: SCREEN_GUTTER,
        }}
      >
        {typeof smallPrint === "string" ? (
          <Text fontSize="text-xs" lineHeight={16} tone="dim" style={{ textAlign: "center" }}>
            {smallPrint}
          </Text>
        ) : (
          smallPrint
        )}
      </View>
      {bar}
    </View>
  );
}

/** Placeholder blocks while a booking screen loads. */
export function BookingLoading({ label }: { label: string }) {
  return (
    <View
      style={{ paddingHorizontal: SCREEN_GUTTER, paddingTop: space.md, gap: space.md }}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityState={{ busy: true }}
    >
      <Skeleton width="100%" height={88} />
      <Skeleton width="100%" height={150} />
      <Skeleton width="100%" height={190} />
    </View>
  );
}

/** A booking screen that could not load. A 404 is said as such; anything else can be tried again. */
export function BookingLoadError({
  error,
  what,
  onRetry,
  tone = "danger",
}: {
  error: unknown;
  /** What could not be loaded: "this booking", "the price". */
  what: string;
  onRetry: () => void;
  /**
   * ENG-440: `brand` draws the lavender disc with the brand glyph (06 2089:33060 "Icon circle" #EDEDFC, the icon stroke
   * #635BE8); the default `danger` is the red one 08 and 13 draw.
   */
  tone?: "danger" | "brand";
}) {
  const { color } = useTheme();
  const missing = apiError(error)?.status === 404;
  const brand = tone === "brand";
  return (
    <View style={{ flex: 1, justifyContent: "center" }}>
      <EmptyState
        variant={brand ? "empty" : "error"}
        icon={<ExclamationTriangleIcon size={28} color={brand ? color.brand : color.danger} />}
        title={missing ? `We couldn't find ${what}` : `We couldn't load ${what}`}
        body={missing ? "It may have been removed." : "Check your connection and try again."}
        actionLabel={missing ? undefined : "Try again"}
        onAction={missing ? undefined : onRetry}
      />
    </View>
  );
}
