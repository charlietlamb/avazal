import type { NotifyAbout } from "@avazal/schema/chat/messages/saved";
import {
  SLACK_KEYWORDS_MAX,
  type SlackNotificationSettings,
} from "@avazal/schema/chat/sidebar/slack-sidebar";
import { Option, Schema } from "effect";

const Notifications = Schema.Struct({
  global: Schema.optional(
    Schema.Struct({
      global_desktop: Schema.optional(Schema.String),
      global_keywords: Schema.optional(Schema.String),
      threads_everything: Schema.optional(Schema.Boolean),
    })
  ),
  channels: Schema.optionalWith(
    Schema.Record({
      key: Schema.String,
      value: Schema.Struct({
        muted: Schema.optional(Schema.Boolean),
        desktop: Schema.optional(Schema.String),
      }),
    }),
    { default: () => ({}) }
  ),
});

/* users.prefs.get returns these prefs as a JSON string; setNotifications returns an object. */
export const NotificationPrefs = Schema.Union(
  Schema.parseJson(Notifications),
  Notifications
);
export type NotificationPrefs = typeof Notifications.Type;

export const mutedIn = (prefs: NotificationPrefs): readonly string[] =>
  Object.entries(prefs.channels)
    .filter(([, channel]) => channel.muted === true)
    .map(([id]) => id);

const LEVELS: Readonly<Record<string, NotifyAbout>> = {
  everything: "all",
  mentions: "mentions",
  mention: "mentions",
  nothing: "nothing",
};

const levelOf = (value: string | undefined) =>
  Option.fromNullable(LEVELS[value ?? ""]);

export const notificationSettings = (
  prefs: NotificationPrefs
): Option.Option<typeof SlackNotificationSettings.Encoded> =>
  Option.map(levelOf(prefs.global?.global_desktop), (notifyAbout) => ({
    notifyAbout,
    threadReplies: prefs.global?.threads_everything !== false,
    keywords: (prefs.global?.global_keywords ?? "")
      .split(",")
      .map((keyword) => keyword.trim())
      .filter((keyword) => keyword !== "")
      .slice(0, SLACK_KEYWORDS_MAX),
    channels: Object.entries(prefs.channels).flatMap(([id, channel]) =>
      Option.match(levelOf(channel.desktop), {
        onNone: () => [],
        onSome: (level) => [{ conversationId: id, notifyAbout: level }],
      })
    ),
  }));
