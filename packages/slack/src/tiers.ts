import { Duration } from "effect";

export type Tier = "tier1" | "tier2" | "tier3" | "tier4" | "special" | "none";

export const METHOD_TIERS = {
  "apps.connections.open": "tier1",
  "auth.revoke": "tier3",
  "auth.test": "special",
  "bookmarks.add": "tier2",
  "bookmarks.edit": "tier2",
  "bookmarks.list": "tier3",
  "bookmarks.remove": "tier2",
  "chat.delete": "tier3",
  "chat.deleteScheduledMessage": "tier3",
  "chat.getPermalink": "special",
  "chat.postMessage": "special",
  "chat.scheduleMessage": "tier3",
  "chat.scheduledMessages.list": "tier3",
  "chat.update": "tier3",
  "conversations.archive": "tier2",
  "conversations.close": "tier2",
  "conversations.create": "tier2",
  "conversations.history": "tier3",
  "conversations.info": "tier3",
  "conversations.invite": "tier3",
  "conversations.join": "tier3",
  "conversations.kick": "tier3",
  "conversations.leave": "tier3",
  "conversations.list": "tier2",
  "conversations.mark": "tier3",
  "conversations.members": "tier4",
  "conversations.open": "tier3",
  "conversations.rename": "tier2",
  "conversations.replies": "tier3",
  "conversations.setPurpose": "tier2",
  "conversations.setTopic": "tier2",
  "conversations.unarchive": "tier2",
  "dnd.endSnooze": "tier2",
  "dnd.setSnooze": "tier2",
  "emoji.list": "tier2",
  "files.completeUploadExternal": "tier4",
  "files.getUploadURLExternal": "tier4",
  "files.info": "tier4",
  "oauth.v2.access": "none",
  "pins.add": "tier2",
  "pins.list": "tier2",
  "pins.remove": "tier2",
  "reactions.add": "tier3",
  "reactions.remove": "tier2",
  "search.messages": "tier2",
  "slackLists.items.list": "tier3",
  "slackLists.items.update": "tier3",
  "team.info": "tier3",
  "users.conversations": "tier3",
  "users.getPresence": "tier3",
  "users.info": "tier4",
  "usergroups.list": "tier2",
  "users.list": "tier2",
  "users.profile.set": "tier3",
  "users.setPresence": "tier2",
} as const satisfies Record<string, Tier>;

export type SlackMethod = keyof typeof METHOD_TIERS;

const TIER_INTERVALS: Readonly<Record<Tier, Duration.Duration>> = {
  tier1: Duration.seconds(60),
  tier2: Duration.seconds(3),
  tier3: Duration.millis(1200),
  tier4: Duration.millis(600),
  special: Duration.millis(200),
  none: Duration.zero,
};

const UNLISTED_METHODS: ReadonlySet<SlackMethod> = new Set([
  "conversations.history",
  "conversations.replies",
]);

export const UNLISTED_PAGE_LIMIT = 15;

export interface Budget {
  readonly bucket: string;
  readonly interval: Duration.Duration;
}

export const budgetOf = (method: SlackMethod, listed: boolean): Budget => {
  if (!listed && UNLISTED_METHODS.has(method)) {
    return { bucket: `unlisted:${method}`, interval: Duration.seconds(60) };
  }
  const tier = METHOD_TIERS[method];
  return { bucket: `${tier}:${method}`, interval: TIER_INTERVALS[tier] };
};

export const pageLimit = (
  method: SlackMethod,
  listed: boolean,
  asked: number
) =>
  !listed && UNLISTED_METHODS.has(method)
    ? Math.min(asked, UNLISTED_PAGE_LIMIT)
    : asked;
