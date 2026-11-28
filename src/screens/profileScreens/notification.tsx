import React from "react";
import moment from "moment";
import { useNotifications } from "@/backend/useNotification";
import { SubpageHeader, Text } from "@/components/core";
import { NonScrollableContainer } from "@/components/core/non-scrollable-container";
import { useGlobalContext } from "@/context/global-context";
import { useTypedNavigation } from "@/lib/types";
import { ScrollView, View } from "react-native";
import { useEffect } from "react";
import { ink, radius, SCREEN_GUTTER } from "@/lib/design-tokens";
import { useTheme } from "@/lib/theme";
import { RefreshControl } from "react-native";
import { Avatar, EmptyState } from "@/components/core";
import { BellIcon } from "react-native-heroicons/outline";
import { colors } from "@/lib/design-tokens";
import { imageUrlOf, photoUrlOf } from "@/lib/image-url";

// Notifications 2097:31454: a row is padded 16/24 with 12 between the avatar and the text, items centred; the text
// column has 4 between the paragraph and the time.
const AVATAR_SIZE = 48;
const ROW_GAP = 12;
const TEXT_GAP = 4;
// One paragraph at 22pt leading: the name Bold 16/22 runs into the message Regular 14/22.
const PARAGRAPH_LEADING = 22;

// Copied from ProfileAvatar (components/profile/post-auth/profile-img.tsx), which ENG-438 owns.
const initialsOf = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

/**
 * The 48 avatar of a row. With a photo it is the kit `Avatar`. Without one the frame draws a `brandPanel` disc with
 * no ring and SemiBold 16/24 brand initials, which the kit's 48 (14/20 at 70%) does not (kit-api D3), so it is drawn
 * here: ProfileAvatar's disc without its ring.
 */
function NotificationAvatar({ uri, name }: { uri: React.ComponentProps<typeof Avatar>["uri"]; name: string }) {
  const { color } = useTheme();
  if (photoUrlOf(uri)) return <Avatar uri={uri} name={name} size={AVATAR_SIZE} />;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={name ? `${name}'s profile photo` : "Profile photo"}
      style={{
        width: AVATAR_SIZE,
        height: AVATAR_SIZE,
        borderRadius: radius.full,
        backgroundColor: color.brandPanel,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {/* The disc is a fixed size, so the initial does not scale with the text size. */}
      <Text fontSize="text-md" fontWeight="font-semibold" tone="brand" allowFontScaling={false}>
        {initialsOf(name)}
      </Text>
    </View>
  );
}

interface NotificationProps {}

const NotificationScreen: React.FC<NotificationProps> = () => {
  const { theme } = useGlobalContext();

  const isDarkMode = theme === "dark";
  const router = useTypedNavigation();

  const { notifications, getNotifications, markAllAsRead } = useNotifications();
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const { color } = useTheme();
  // Which ones were unread when the screen opened: opening marks them all read,
  // and the frame's brand dot is for exactly those.
  const [unreadOnOpen, setUnreadOnOpen] = React.useState<Set<string>>(new Set());

  const mounted = React.useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // One path for opening and for pull-to-refresh: fetch, remember what is unread
  // right now (added to what was, so a refresh does not lose earlier dots), then
  // mark it read. A refresh used to fetch only, leaving anything that arrived
  // meanwhile unread on the server and without a dot.
  const load = React.useCallback(async () => {
    const fetchedNotifications = await getNotifications();
    if (!mounted.current) return;
    setUnreadOnOpen((previous) => {
      const next = new Set(previous);
      fetchedNotifications
        .filter((notification) => !notification.is_read)
        .forEach((notification) => next.add(notification.id));
      return next;
    });
    await markAllAsRead(fetchedNotifications);
  }, [getNotifications, markAllAsRead]);

  const handleRefresh = React.useCallback(async () => {
    setIsRefreshing(true);
    try {
      await load();
    } finally {
      setIsRefreshing(false);
    }
  }, [load]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <NonScrollableContainer>
      <SubpageHeader title="Notifications" />
      {/* The frame closes the header with a hairline. */}
      <View style={{ height: 1, backgroundColor: color.line }} />

      <ScrollView
        contentContainerStyle={
          notifications.length === 0
            ? { flexGrow: 1, justifyContent: "center" }
            : { paddingBottom: 24 }
        }
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={ink.body(isDarkMode)}
            colors={[colors.dark.brand]}
          />
        }
      >
        {notifications.length === 0 ? (
          <EmptyState
            icon={<BellIcon size={26} color={ink.brandText(isDarkMode)} />}
            title="Nothing new"
            body="Replies, offers and booking updates will appear here."
          />
        ) : null}
        {notifications.map((notification) => (
          <View
            key={notification.id}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: ROW_GAP,
              paddingVertical: 16,
              paddingHorizontal: SCREEN_GUTTER,
            }}
          >
            <NotificationAvatar
              uri={imageUrlOf(notification.user.image)}
              name={notification.user.first_name}
            />
            <View style={{ flex: 1, gap: TEXT_GAP }}>
              {/* Figma sets the mixed 16/14 run at 22 leading but boxes two lines at 45 (JSON); the extra point keeps the
                  99pt row (2097:31454), or the rows drift up a point each. */}
              <Text numberOfLines={2} lineHeight={PARAGRAPH_LEADING} style={{ paddingBottom: 1 }}>
                <Text fontSize="text-md" fontWeight="font-bold" lineHeight={PARAGRAPH_LEADING}>
                  {notification.user.first_name}{" "}
                </Text>
                <Text fontSize="text-sm" tone="body" lineHeight={PARAGRAPH_LEADING}>
                  {notification.message}
                </Text>
              </Text>
              <Text fontSize="text-xs" tone="dim" lineHeight={18}>
                {moment(notification.created_at).fromNow()}
              </Text>
            </View>
            {unreadOnOpen.has(notification.id) ? (
              <View
                accessibilityLabel="Unread"
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: radius.full,
                  backgroundColor: color.brand,
                }}
              />
            ) : null}
          </View>
        ))}
      </ScrollView>
    </NonScrollableContainer>
  );
};

export default NotificationScreen;
