import { Schema } from "effect";
import { ExternalId } from "./chat-ids";

export const SlackSidebarFilter = Schema.Literal(
  "all",
  "active",
  "unreads",
  "mentions"
);
export type SlackSidebarFilter = typeof SlackSidebarFilter.Type;

export const SlackSidebarPrefs = Schema.Struct({
  filter: SlackSidebarFilter,
  hideMuted: Schema.Boolean,
});
export type SlackSidebarPrefs = typeof SlackSidebarPrefs.Type;

export const SlackConversationActivity = Schema.Struct({
  conversationId: ExternalId,
  latestAt: Schema.Date,
});
export type SlackConversationActivity = typeof SlackConversationActivity.Type;

export const SLACK_ACTIVE_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
