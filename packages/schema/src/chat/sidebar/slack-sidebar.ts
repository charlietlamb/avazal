import { Schema } from "effect";
import { ExternalId } from "../ids";
import { NotifyAbout } from "../messages/saved";

export const SlackSidebarFilter = Schema.Literal(
  "all",
  "active",
  "unreads",
  "mentions"
);
export type SlackSidebarFilter = typeof SlackSidebarFilter.Type;

export const SlackSectionSort = Schema.Literal(
  "alphabetical",
  "recent",
  "priority"
);
export type SlackSectionSort = typeof SlackSectionSort.Type;

export const SlackSidebarPrefs = Schema.Struct({
  filter: SlackSidebarFilter,
  hideMuted: Schema.Boolean,
  boostMentions: Schema.optional(Schema.Boolean),
  agentsInApps: Schema.optional(Schema.Boolean),
  agents: Schema.optional(Schema.Array(Schema.String)),
});
export type SlackSidebarPrefs = typeof SlackSidebarPrefs.Type;

export const SlackConversationActivity = Schema.Struct({
  conversationId: ExternalId,
  latestAt: Schema.Date,
});
export type SlackConversationActivity = typeof SlackConversationActivity.Type;

export const SLACK_KEYWORDS_MAX = 100;

export const SlackChannelNotify = Schema.Struct({
  conversationId: ExternalId,
  notifyAbout: Schema.optional(NotifyAbout),
  desktopPush: Schema.optional(Schema.Boolean),
  followAllThreads: Schema.optional(Schema.Boolean),
  suppressBroadcasts: Schema.optional(Schema.Boolean),
});
export type SlackChannelNotify = typeof SlackChannelNotify.Type;

export const SlackNotificationSettings = Schema.Struct({
  notifyAbout: Schema.optional(NotifyAbout),
  desktopPush: Schema.optional(Schema.Boolean),
  groupDmNotifyAbout: Schema.optional(NotifyAbout),
  threadReplies: Schema.optional(Schema.Boolean),
  keywords: Schema.optional(
    Schema.Array(Schema.String).pipe(Schema.maxItems(SLACK_KEYWORDS_MAX))
  ),
  channels: Schema.optional(Schema.Array(SlackChannelNotify)),
});
export type SlackNotificationSettings = typeof SlackNotificationSettings.Type;

export const SLACK_ACTIVE_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
