import { Panel } from "@/components/booking/parts";
import { Button, Text } from "@/components/core";
import { DayStatus } from "@/lib/booking";
import { CourierRider, riderContact } from "@/lib/delivery";
import { CallCopy, StatusButton, telUrl } from "@/lib/day-of";
import { MIN_TOUCH_TARGET, radius, space } from "@/lib/design-tokens";
import { useTheme } from "@/lib/theme";
import { toast } from "@/lib/toast";
import React, { useRef, useState } from "react";
import { ActivityIndicator, Linking, TouchableOpacity, View } from "react-native";
import { ChevronRightIcon } from "react-native-heroicons/mini";
import { MapPinIcon } from "react-native-heroicons/outline";
import { CheckIcon } from "react-native-heroicons/solid";

/**
 * One stage-changing tap at a time (the brief: "blocks double taps"). `run` does
 * nothing while another is going; `running` names the one in flight, for its spinner.
 */
export function useGuardedTap() {
  const busy = useRef(false);
  const [running, setRunning] = useState<string | null>(null);
  const run = async (key: string, work: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    setRunning(key);
    try {
      await work();
    } finally {
      busy.current = false;
      setRunning(null);
    }
  };
  return { running, run };
}

/**
 * One preset tap, the 2.1 "Status button (Chip)" (06 2089:35891, 35964): 44 high, r12, white with a 1pt `line` edge
 * and a Medium 14/20 label; chosen, `brandPanel` with a 1pt `brand` edge and a SemiBold `brand` label. Dimmed to 50% while
 * it is shut (36101). It shares the row's width with its neighbours, so a label wider than the kit's 16 side padding
 * ("Running late" in 108.7) keeps a small padding and stays on one line. The day-of item ticks draw it too.
 */
export function StatusChip({
  label,
  chosen = false,
  disabled = false,
  dimmed = disabled,
  sending = false,
  onPress,
  accessibilityLabel,
}: {
  label: string;
  chosen?: boolean;
  disabled?: boolean;
  /** Drawn at 50%. Default: while `disabled`. */
  dimmed?: boolean;
  /** A spinner in place of the label. */
  sending?: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
}) {
  const { color } = useTheme();
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected: chosen, disabled }}
      disabled={disabled}
      activeOpacity={0.7}
      onPress={onPress}
      style={{
        flex: 1,
        minHeight: MIN_TOUCH_TARGET,
        paddingHorizontal: space.xs,
        borderRadius: radius.button,
        borderWidth: 1,
        borderColor: chosen ? color.brand : color.line,
        backgroundColor: chosen ? color.brandPanel : color.surface,
        alignItems: "center",
        justifyContent: "center",
        opacity: dimmed ? 0.5 : 1,
      }}
    >
      {sending ? (
        <ActivityIndicator size="small" color={color.brandText} />
      ) : (
        <Text
          fontSize="text-sm"
          lineHeight={20}
          fontWeight={chosen ? "font-semibold" : "font-medium"}
          tone={chosen ? "brand" : "default"}
          style={{ textAlign: "center" }}
        >
          {label}
        </Text>
      )}
    </TouchableOpacity>
  );
}

/** The preset buttons: two or three in a row, the one last tapped filled in. No free text. */
export function StatusButtons({
  buttons,
  mine,
  disabled,
  sending,
  onTap,
}: {
  buttons: StatusButton[];
  mine: DayStatus;
  disabled: boolean;
  /** The status being sent now. */
  sending: string | null;
  onTap: (status: StatusButton["status"]) => void;
}) {
  return (
    <View style={{ flexDirection: "row", gap: space.sm }}>
      {buttons.map((button) => (
        <StatusChip
          key={button.status}
          label={button.label}
          chosen={mine === button.status}
          disabled={disabled || sending !== null}
          dimmed={disabled}
          sending={sending === button.status}
          onPress={() => onTap(button.status)}
        />
      ))}
    </View>
  );
}

/** ENG-414: "Track rider" and a call to the rider's own phone, while a rider is on the leg (the server sends them only then). */
export function RiderContact({ rider }: { rider: CourierRider | null | undefined }) {
  const { color } = useTheme();
  const contact = riderContact(rider);
  if (!contact) return null;
  const { call, trackUrl } = contact;
  const track = () => {
    if (!trackUrl) return;
    void Linking.openURL(trackUrl).catch(() => toast.error("The tracking page could not be opened"));
  };
  return (
    <View style={{ gap: space.sm }}>
      {trackUrl ? (
        <Button variant="outline" onPress={track} accessibilityLabel="Track rider">
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
            <MapPinIcon size={20} color={color.text} />
            <Text fontSize="text-md" fontWeight="font-bold">
              Track rider
            </Text>
          </View>
        </Button>
      ) : null}
      {call ? <CallButton copy={call} /> : null}
    </View>
  );
}

/**
 * Call: a direct dial from the phone, with the line that says when calls are open. The 2.1 kit Secondary (outline) at
 * 44, with no icon and a SemiBold 14/20 brand label, and its note 12/16 at 60% `noteGap` under it (default 4: 06
 * 2089:35891 "Call"; 09 2095:23664 draws the same; 09 2094:23133 / 23337 draw 12). `faded`: while it is shut, the whole
 * button at 50% with its brand label, as 06 2089:36101 draws it; without it a shut button is the kit's neutral
 * Secondary, the grey `line` edge with the dim label (09 2094:23337 "Secondary button · Call Rohan").
 */
export function CallButton({ copy, faded = false, noteGap = space.xs }: { copy: CallCopy; faded?: boolean; noteGap?: number }) {
  const { color } = useTheme();
  const shut = !copy.number;
  const dial = () => {
    if (!copy.number) return;
    void Linking.openURL(telUrl(copy.number)).catch(() =>
      toast.error("The call could not be started", { message: "Check that this phone can make calls." })
    );
  };
  return (
    <View style={{ gap: noteGap }}>
      {/* The fade is on a wrapper: Button's own press feedback sets the opacity it draws with, so a `style` opacity
          would be overridden. */}
      <View style={{ opacity: faded && shut ? 0.5 : 1 }}>
        <Button
          variant="outline"
          tone={shut && !faded ? "neutral" : undefined}
          size="compact"
          disabled={shut}
          onPress={dial}
          accessibilityLabel={copy.label}
        >
          <Text
            fontSize="text-sm"
            lineHeight={20}
            fontWeight="font-semibold"
            style={{ color: shut && !faded ? color.textDim : color.brandText, textAlign: "center" }}
          >
            {copy.label}
          </Text>
        </Button>
      </View>
      <Text fontSize="text-xs" lineHeight={16} tone="dim" style={{ textAlign: "center" }}>
        {copy.note}
      </Text>
    </View>
  );
}

/**
 * A words-and-chevron row: "The shop isn't here?", "Extend this rental". Dimmed and still while `disabled`. `danger`: a row
 * that ends something ("End the rental early"), its title in red.
 */
export function LinkRow({
  title,
  sub,
  onPress,
  disabled = false,
  first = true,
  danger = false,
}: {
  title: string;
  sub?: string | null;
  onPress: () => void;
  disabled?: boolean;
  first?: boolean;
  danger?: boolean;
}) {
  const { color } = useTheme();
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={sub ? `${title} ${sub}` : title}
      accessibilityState={{ disabled }}
      disabled={disabled}
      activeOpacity={0.7}
      onPress={onPress}
      style={{
        minHeight: MIN_TOUCH_TARGET + 12,
        flexDirection: "row",
        alignItems: "center",
        gap: space.md,
        padding: space.md,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: color.line,
      }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text fontSize="text-md" fontWeight="font-bold" tone={disabled ? "body" : danger ? "danger" : "default"}>
          {title}
        </Text>
        {sub ? (
          <Text fontSize="text-sm" tone="body">
            {sub}
          </Text>
        ) : null}
      </View>
      {disabled ? null : <ChevronRightIcon size={20} color={color.textBody} />}
    </TouchableOpacity>
  );
}

export interface StepRow {
  label: string;
  sub?: string;
  state: "done" | "next" | "todo";
}

/** The steps of a handover or a return: a tick for what is done, a ring for what is next. */
export function StepList({ steps }: { steps: StepRow[] }) {
  const { color } = useTheme();
  return (
    <View>
      {steps.map((step, index) => {
        const done = step.state === "done";
        const next = step.state === "next";
        const last = index === steps.length - 1;
        return (
          <View
            // By place: a courier's tracker repeats labels ("Rider booked" on both legs).
            key={index}
            accessible
            accessibilityLabel={`${step.label}${step.sub ? `. ${step.sub}` : ""}${done ? ", done" : next ? ", next" : ""}`}
            style={{ flexDirection: "row", gap: space.md }}
          >
            <View style={{ alignItems: "center" }}>
              <View
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: radius.full,
                  borderWidth: done ? 0 : 2,
                  borderColor: next ? color.brand : color.inputLine,
                  backgroundColor: done ? color.successWash : "transparent",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {done ? (
                  <CheckIcon size={14} color={color.success} />
                ) : next ? (
                  <View style={{ width: 10, height: 10, borderRadius: radius.full, backgroundColor: color.brand }} />
                ) : null}
              </View>
              {last ? null : <View style={{ width: 1, flex: 1, minHeight: space.md, backgroundColor: color.inputLine }} />}
            </View>
            <View style={{ flex: 1, gap: 2, paddingBottom: last ? 0 : space.md }}>
              <Text fontSize="text-md" fontWeight="font-bold">
                {step.label}
              </Text>
              {step.sub ? (
                <Text fontSize="text-sm" tone={done ? "success" : "body"}>
                  {step.sub}
                </Text>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/**
 * A card with a small heading, for a block of a day-of screen. The defaults are the card every caller had before 2.1
 * (padding and gap 14, a Bold title). ENG-431 opt-ins, each from a frame: `boxed={false}` drops the card (no fill, no
 * edge, no padding: 06 2089:35891 "Your handover code", 2090:20980); `gap` and `padding` are the frame's (16/16 for 06
 * 2089:35964's basket code card, 12 gap for 37117 "When it arrives"); `titleWeight="semibold"` is the 06 title, SemiBold
 * 16/24 (09's blocks draw Bold, so it is not the default).
 */
export function Block({
  title,
  children,
  boxed = true,
  gap = space.md,
  padding = space.md,
  titleWeight = "bold",
}: {
  title?: string;
  children: React.ReactNode;
  boxed?: boolean;
  gap?: number;
  padding?: number;
  titleWeight?: "bold" | "semibold";
}) {
  const heading = title ? (
    <Text fontSize="text-md" lineHeight={24} fontWeight={titleWeight === "semibold" ? "font-semibold" : "font-bold"} accessibilityRole="header">
      {title}
    </Text>
  ) : null;
  if (!boxed) {
    return (
      <View style={{ gap }}>
        {heading}
        {children}
      </View>
    );
  }
  return (
    <Panel style={{ padding, gap }}>
      {heading}
      {children}
    </Panel>
  );
}
