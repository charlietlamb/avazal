import { ExternalId } from "@avazal/schema/chat/ids";
import { SIDEBAR_SNAPSHOT_MAX_CONVERSATIONS } from "@avazal/schema/chat/sidebar/sections";
import {
  SLACK_KEYWORDS_MAX,
  type SlackChannelNotify,
  type SlackNotificationSettings,
} from "@avazal/schema/chat/sidebar/slack-sidebar";
import { Option, Schema } from "effect";

const Notifications = Schema.Struct({
  global: Schema.optional(Schema.Unknown),
  channels: Schema.optional(Schema.Unknown),
});

export const NotificationPrefs = Schema.Union(
  Schema.parseJson(Notifications),
  Notifications
);
type NotificationPrefs = typeof Notifications.Type;

const decodeChannelPrefs = Schema.decodeUnknownOption(
  Schema.Struct({
    desktop: Schema.optional(Schema.Unknown),
    desktop_push_enabled: Schema.optional(Schema.Unknown),
    follow_all_threads: Schema.optional(Schema.Unknown),
    muted: Schema.optional(Schema.Unknown),
    suppress_at_channel: Schema.optional(Schema.Unknown),
  })
);

const decodeGlobalPrefs = Schema.decodeUnknownOption(
  Schema.Struct({
    global_desktop: Schema.optional(Schema.Unknown),
    global_desktop_push_enabled: Schema.optional(Schema.Unknown),
    global_keywords: Schema.optional(Schema.Unknown),
    global_mpdm_desktop: Schema.optional(Schema.Unknown),
    threads_everything: Schema.optional(Schema.Unknown),
  })
);

const decodeChannels = Schema.decodeUnknownOption(
  Schema.Record({ key: Schema.String, value: Schema.Unknown })
);
const validId = Schema.is(ExternalId);
const boolean = (value: unknown) =>
  typeof value === "boolean" ? value : undefined;

const optionalBoolean = (value: unknown) =>
  value === undefined || typeof value === "boolean";

const channelEntries = (raw: unknown) =>
  Option.flatMap(decodeChannels(raw), (channels) =>
    Option.all(
      Object.entries(channels).map(([id, prefs]) =>
        validId(id)
          ? Option.map(decodeChannelPrefs(prefs), (channel) => ({
              id,
              channel,
            }))
          : Option.none()
      )
    )
  );

export const mutedIn = (prefs: NotificationPrefs) =>
  channelEntries(prefs.channels).pipe(
    Option.filter((entries) =>
      entries.every(({ channel }) => optionalBoolean(channel.muted))
    ),
    Option.map((entries) =>
      entries.flatMap(({ id, channel }) => (channel.muted === true ? [id] : []))
    )
  );

const levelOf = (value: unknown) => {
  switch (value) {
    case "everything":
      return "all";
    case "mentions_dms":
    case "mentions":
    case "mention":
      return "mentions";
    case "nothing":
      return "nothing";
    default:
      return;
  }
};

const keywordsOf = (value: unknown) =>
  typeof value === "string"
    ? value
        .split(",")
        .map((keyword) => keyword.trim())
        .filter((keyword) => keyword !== "")
        .slice(0, SLACK_KEYWORDS_MAX)
    : undefined;

type ChannelEntry = Option.Option.Value<
  ReturnType<typeof channelEntries>
>[number];

const channelSettingsOf = ({
  id,
  channel,
}: ChannelEntry): readonly (typeof SlackChannelNotify.Encoded)[] => {
  const notifyAbout = levelOf(channel.desktop);
  const desktopPush = boolean(channel.desktop_push_enabled);
  const followAllThreads = boolean(channel.follow_all_threads);
  const suppressBroadcasts = boolean(channel.suppress_at_channel);
  if (
    notifyAbout === undefined &&
    desktopPush === undefined &&
    followAllThreads === undefined &&
    suppressBroadcasts === undefined
  ) {
    return [];
  }
  return [
    {
      conversationId: id,
      notifyAbout,
      desktopPush,
      followAllThreads,
      suppressBroadcasts,
    },
  ];
};

export const notificationSettings = (
  prefs: NotificationPrefs
): Option.Option<typeof SlackNotificationSettings.Encoded> => {
  const global = Option.getOrUndefined(decodeGlobalPrefs(prefs.global));
  const notifyAbout = levelOf(global?.global_desktop);
  const desktopPush = boolean(global?.global_desktop_push_enabled);
  const groupDmNotifyAbout = levelOf(global?.global_mpdm_desktop);
  const threadReplies = boolean(global?.threads_everything);
  const keywords = keywordsOf(global?.global_keywords);
  const channels = Option.getOrUndefined(
    channelEntries(prefs.channels).pipe(
      Option.filter((entries) =>
        entries.every(
          ({ channel }) =>
            (channel.desktop === undefined ||
              channel.desktop === "default" ||
              levelOf(channel.desktop) !== undefined) &&
            optionalBoolean(channel.desktop_push_enabled) &&
            optionalBoolean(channel.follow_all_threads) &&
            optionalBoolean(channel.suppress_at_channel)
        )
      ),
      Option.map((entries) => entries.flatMap(channelSettingsOf)),
      Option.filter(
        (settings) => settings.length <= SIDEBAR_SNAPSHOT_MAX_CONVERSATIONS
      )
    )
  );
  return notifyAbout === undefined &&
    desktopPush === undefined &&
    groupDmNotifyAbout === undefined &&
    threadReplies === undefined &&
    keywords === undefined &&
    channels === undefined
    ? Option.none()
    : Option.some({
        notifyAbout,
        desktopPush,
        groupDmNotifyAbout,
        threadReplies,
        keywords,
        ...(channels === undefined ? {} : { channels }),
      });
};
