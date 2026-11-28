import { useProfile } from "@/backend/profile";
import { BottomBar, SubpageHeader, Text, useFieldSurfaceStyle } from "@/components/core";
import { NonScrollableContainer } from "@/components/core/non-scrollable-container";
import { useTypedNavigation } from "@/lib/types";
import { useRoute } from "@react-navigation/native";
import { useRef, useState } from "react";
import { TextInput, View } from "react-native";
import { ChevronRightIcon } from "react-native-heroicons/mini";
import { KeyboardAwareScrollView } from "react-native-keyboard-aware-scroll-view";

import { toast } from "@/lib/toast";
import { SCREEN_GUTTER, fontFamily } from "@/lib/design-tokens";
import { useTheme } from "@/lib/theme";

/** Dev-only seed (design fixture 2097:31952): the typed feedback and the focused edge. Submit is not guarded. */
type FeedbackDesign = { text?: string; focused?: boolean };

// 2097:31952: the copy sits 8 under the header on the 24 gutter, 16 between blocks,
// and the box is 200 high with its text 13 in (1pt edge + 12).
const TOP_INSET = 8;
const BLOCK_GAP = 16;
const FIELD_HEIGHT = 200;
const FIELD_PADDING = 12;

interface FeedbackNReviewProps {}

const FeedbackNReviewScreen: React.FC<FeedbackNReviewProps> = () => {
  const { giveFeedback } = useProfile();
  const { color } = useTheme();
  const router = useTypedNavigation();
  const route = useRoute();
  const design = __DEV__ ? (route.params as { design?: FeedbackDesign } | undefined)?.design : undefined;

  const [feedback, setFeedback] = useState<string>(design?.text ?? "");
  const [focused, setFocused] = useState(design?.focused ?? false);
  const submitting = useRef(false);
  // The ref guards a double tap; this state draws it. Reading the ref in render left the button drawn disabled after a
  // failed send whenever anything re-rendered mid-request (2097:31861 shows Report enabled under the error toast).
  const [busy, setBusy] = useState(false);
  // The bar's height, so the error toast sits 8 above it rather than over Submit feedback.
  const [barHeight, setBarHeight] = useState(0);

  // The kit focus edge is 1.5 where the frame draws 1: the padding gives back the 0.5 so the text does not move.
  const inset = focused ? 0.5 : 0;
  const surface = useFieldSurfaceStyle({ focused, multiline: true });

  const handleFeedBackPress = async () => {
    if (submitting.current) return;

    submitting.current = true;
    setBusy(true);
    try {
      await giveFeedback(feedback.trim());
      setFeedback("");
      toast.success("Your feedback has been sent");
      router.goBack();
    } catch {
      toast.error("Couldn’t send your feedback", barHeight ? { bottomOffset: barHeight + 8 } : undefined);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  return (
    <NonScrollableContainer>
      <SubpageHeader title="Feedback & Review" />

      <KeyboardAwareScrollView
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: SCREEN_GUTTER,
          paddingTop: TOP_INSET,
          gap: BLOCK_GAP,
        }}
      >
        <Text fontSize="text-sm" lineHeight={21}>
          Thanks for sending us your feedback and ideas to improve. We can’t
          respond to all individually, but we’ll pass it on to the teams who are
          working to help make Renit better for everyone.
        </Text>

        <TextInput
          // The core Text's cap, so the box's text cannot outgrow the copy around it.
          maxFontSizeMultiplier={1.4}
          style={[
            surface,
            {
              height: FIELD_HEIGHT,
              paddingHorizontal: FIELD_PADDING - inset,
              paddingVertical: FIELD_PADDING - inset,
              textAlignVertical: "top",
              // A bare TextInput falls back to the system face at 16; the frame types in the app font at 14/20.
              fontFamily: fontFamily.regular,
              fontSize: 14,
              lineHeight: 20,
              color: color.text,
            },
          ]}
          multiline={true}
          numberOfLines={10}
          placeholder="Share your thoughts..."
          placeholderTextColor={color.textDim}
          autoComplete="off"
          autoCorrect={false}
          value={feedback}
          onChangeText={setFeedback}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
      </KeyboardAwareScrollView>

      <View style={{ paddingHorizontal: SCREEN_GUTTER, paddingBottom: 12, gap: 2 }}>
        <Text fontSize="text-sm" lineHeight={21} tone="body">
          Have any more questions?
        </Text>
        {/* Wraps: at a large font size on a 360dp phone the address and chevron ran off the edge. */}
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 4 }}>
          <Text fontSize="text-sm" lineHeight={21} fontWeight="font-bold">
            Email us at
          </Text>
          <Text fontSize="text-sm" lineHeight={21} fontWeight="font-bold" tone="brand">
            support@simplyrenit.com
          </Text>
          <ChevronRightIcon size={20} color={color.brandText} />
        </View>
      </View>

      <View onLayout={(e) => setBarHeight(e.nativeEvent.layout.height)}>
        {/* The frame's disabled state is the kit Primary disabled, no longer bare grey text. */}
        <BottomBar
          primary={{
            label: "Submit feedback",
            onPress: handleFeedBackPress,
            disabled: !feedback.trim() || busy,
          }}
        />
      </View>
    </NonScrollableContainer>
  );
};

export default FeedbackNReviewScreen;
