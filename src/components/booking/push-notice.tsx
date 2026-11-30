import { useRingPermission } from "@/backend/ring-permission";
import { Notice } from "@/components/booking/parts";
import { customerDeadlineNotice, customerPushNotice } from "@/lib/ring-permission";
import { useRoute } from "@react-navigation/native";
import React, { useEffect, useState } from "react";
import { Pressable } from "react-native";

type Props = { ask?: boolean; deadline?: boolean };

/** The design fixture's stand-in for the phone's permission (dev builds only): "off" draws the line a phone with pushes off sees. */
type PushSeed = { push?: "off" };

/**
 * Whether a design session is on (dev builds only). Read from the import-free session module, as lib/distance.ts does;
 * a release bundle constant-folds `__DEV__` and drops the require.
 */
const inDesignSession = (): boolean =>
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  __DEV__ && Boolean(require("@/dev/design-fixtures/session").designSession());

/**
 * One line for a customer whose phone cannot show a push, with the way to the settings
 * (review before merge, R-1). With `ask`, the first time it opens it also asks the
 * system, here, where the reason is on screen: right after Book now, while the owner is
 * rung. It is the same ask and the same key as the shop's (the permission is one per
 * install), and it never blocks the booking. Without `ask` (the screens with a deadline)
 * it only says so: no second system prompt.
 *
 * Under a design session (ENG-430) the phone's permission is never read, asked or registered: the line is the
 * fixture's (`design.push` on the route), and `LivePushNotice`, the only place the permission hook runs, never mounts.
 */
export function PushNotice(props: Props) {
  // Unconditional: the hook order must not depend on the session.
  const route = useRoute();
  if (inDesignSession()) {
    const seed = (route.params as { design?: PushSeed } | undefined)?.design;
    if (seed?.push !== "off") return null;
    // "settings": a phone that said no, which only the settings can change (ringsHere is false for it).
    const line = props.deadline ? customerDeadlineNotice("settings") : customerPushNotice("settings");
    return line ? <Line text={line} onPress={() => undefined} /> : null;
  }
  return <LivePushNotice {...props} />;
}

function Line({ text, onPress }: { text: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityHint="Opens the phone's settings" onPress={onPress}>
      <Notice tone="warning" icon="warning">
        {text}
      </Notice>
    </Pressable>
  );
}

function LivePushNotice({ ask = false, deadline = false }: Props) {
  const { state, askOnce, openSettings } = useRingPermission();
  // Until the system's prompt has been answered the line would sit behind it saying the wrong thing.
  const [asking, setAsking] = useState(ask);

  useEffect(() => {
    if (!ask || state !== "ask") return;
    void askOnce().finally(() => setAsking(false));
  }, [ask, state, askOnce]);

  // A phone that is already allowed (or cannot be asked) never reaches "ask" to clear this.
  useEffect(() => {
    if (state && state !== "ask") setAsking(false);
  }, [state]);

  const line = asking ? null : deadline ? customerDeadlineNotice(state) : customerPushNotice(state);
  if (!line) return null;
  return <Line text={line} onPress={openSettings} />;
}
