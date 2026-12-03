import { Duration } from "effect";

type Tier = "tier1" | "tier2" | "tier3" | "tier4" | "special" | "none";

type RetryPolicy = "safe" | "never";

type Verb = "GET" | "POST";

interface MethodSpec {
  readonly retry: RetryPolicy;
  readonly tier: Tier;
  readonly verb?: Verb;
}

const SLACK_METHODS = {
  "apps.connections.open": { tier: "tier1", retry: "safe" },
  "auth.revoke": { tier: "tier3", retry: "safe" },
  "conversations.listConnectInvites": { tier: "tier1", retry: "safe" },
  "conversations.inviteShared": { tier: "tier2", retry: "never" },
  "conversations.acceptSharedInvite": { tier: "tier2", retry: "never" },
  "conversations.approveSharedInvite": { tier: "tier3", retry: "never" },
  "conversations.declineSharedInvite": {
    tier: "tier3",
    retry: "never",
    verb: "GET",
  },
  "auth.test": { tier: "special", retry: "safe" },
  "workflows.featured.list": { tier: "tier2", retry: "safe" },
  "workflows.featured.add": { tier: "tier2", retry: "never" },
  "workflows.featured.remove": { tier: "tier2", retry: "never" },
  "workflows.featured.set": { tier: "tier2", retry: "never" },
  "bookmarks.add": { tier: "tier2", retry: "never" },
  "bookmarks.edit": { tier: "tier2", retry: "never" },
  "bookmarks.list": { tier: "tier3", retry: "safe" },
  "bookmarks.remove": { tier: "tier2", retry: "never" },
  "canvases.create": { tier: "tier2", retry: "never" },
  "canvases.getContent": { tier: "tier3", retry: "safe" },
  "canvases.edit": { tier: "tier3", retry: "never" },
  "canvases.sections.lookup": { tier: "tier3", retry: "safe" },
  "chat.delete": { tier: "tier3", retry: "never" },
  "chat.deleteScheduledMessage": { tier: "tier3", retry: "never" },
  "chat.getPermalink": { tier: "special", retry: "safe" },
  "chat.postEphemeral": { tier: "special", retry: "never" },
  "chat.postMessage": { tier: "special", retry: "never" },
  "chat.scheduleMessage": { tier: "tier3", retry: "never" },
  "chat.scheduledMessages.list": { tier: "tier3", retry: "safe" },
  "chat.unfurl": { tier: "tier3", retry: "never" },
  "chat.update": { tier: "tier3", retry: "never" },
  "conversations.archive": { tier: "tier2", retry: "never" },
  "conversations.close": { tier: "tier2", retry: "never" },
  "conversations.create": { tier: "tier2", retry: "never" },
  "conversations.history": { tier: "tier3", retry: "safe" },
  "conversations.info": { tier: "tier3", retry: "safe" },
  "conversations.invite": { tier: "tier3", retry: "never" },
  "conversations.join": { tier: "tier3", retry: "never" },
  "conversations.kick": { tier: "tier3", retry: "never" },
  "conversations.leave": { tier: "tier3", retry: "never" },
  "conversations.list": { tier: "tier2", retry: "safe" },
  "conversations.mark": { tier: "tier3", retry: "safe" },
  "conversations.members": { tier: "tier4", retry: "safe" },
  "conversations.open": { tier: "tier3", retry: "safe" },
  "conversations.rename": { tier: "tier2", retry: "never" },
  "conversations.replies": { tier: "tier3", retry: "safe" },
  "conversations.setPurpose": { tier: "tier2", retry: "never" },
  "conversations.setTopic": { tier: "tier2", retry: "never" },
  "conversations.unarchive": { tier: "tier2", retry: "never" },
  "dnd.endDnd": { tier: "tier2", retry: "never" },
  "dnd.endSnooze": { tier: "tier2", retry: "never" },
  "dnd.info": { tier: "tier3", retry: "safe", verb: "GET" },
  "dnd.setSnooze": { tier: "tier2", retry: "safe" },
  "emoji.list": { tier: "tier2", retry: "safe" },
  "files.completeUploadExternal": { tier: "tier4", retry: "never" },
  "files.getUploadURLExternal": { tier: "tier4", retry: "never" },
  "files.info": { tier: "tier4", retry: "safe" },
  "lists.columns.create": { tier: "tier2", retry: "never" },
  "oauth.v2.access": { tier: "none", retry: "never" },
  "pins.add": { tier: "tier2", retry: "never" },
  "pins.list": { tier: "tier2", retry: "safe" },
  "pins.remove": { tier: "tier2", retry: "never" },
  "reactions.add": { tier: "tier3", retry: "never" },
  "reactions.get": { tier: "tier3", retry: "safe" },
  "reactions.remove": { tier: "tier2", retry: "never" },
  "search.messages": { tier: "tier2", retry: "safe" },
  "slackLists.access.set": { tier: "tier3", retry: "safe" },
  "slackLists.create": { tier: "tier2", retry: "never" },
  "slackLists.items.create": { tier: "tier3", retry: "never" },
  "slackLists.items.delete": { tier: "tier2", retry: "never" },
  "slackLists.items.info": { tier: "tier2", retry: "safe" },
  "slackLists.items.list": { tier: "tier2", retry: "safe" },
  "slackLists.items.update": { tier: "tier3", retry: "never" },
  "team.info": { tier: "tier3", retry: "safe" },
  "users.conversations": { tier: "tier3", retry: "safe" },
  "users.getPresence": { tier: "tier3", retry: "safe" },
  "users.info": { tier: "tier4", retry: "safe" },
  "usergroups.create": { tier: "tier2", retry: "never" },
  "usergroups.update": { tier: "tier2", retry: "never" },
  "usergroups.enable": { tier: "tier2", retry: "never" },
  "usergroups.disable": { tier: "tier2", retry: "never" },
  "usergroups.users.update": { tier: "tier2", retry: "never" },
  "usergroups.list": { tier: "tier2", retry: "safe" },
  "users.list": { tier: "tier2", retry: "safe" },
  "users.profile.set": { tier: "tier3", retry: "safe" },
  "users.setPhoto": { tier: "tier2", retry: "never" },
  "users.deletePhoto": { tier: "tier2", retry: "never" },
  "users.setPresence": { tier: "tier2", retry: "safe" },
  "views.open": { tier: "tier4", retry: "never" },
  "views.publish": { tier: "tier4", retry: "never" },
  "views.update": { tier: "tier4", retry: "never" },
} as const satisfies Record<string, MethodSpec>;

export type SlackMethod = keyof typeof SLACK_METHODS;

export const retriesSafely = (method: SlackMethod) =>
  SLACK_METHODS[method].retry === "safe";

export const verbOf = (method: SlackMethod): Verb => {
  const spec: MethodSpec = SLACK_METHODS[method];
  return spec.verb ?? "POST";
};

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

const UNLISTED_PAGE_LIMIT = 15;

const TIER_BURSTS: Readonly<Record<Tier, number>> = {
  tier1: 1,
  tier2: 3,
  tier3: 5,
  tier4: 5,
  special: 1,
  none: 1,
};

interface Budget {
  readonly bucket: string;
  readonly burst: number;
  readonly interval: Duration.Duration;
}

export const budgetOf = (method: SlackMethod, listed: boolean): Budget => {
  if (!listed && UNLISTED_METHODS.has(method)) {
    return {
      bucket: `unlisted:${method}`,
      burst: 1,
      interval: Duration.seconds(60),
    };
  }
  const { tier } = SLACK_METHODS[method];
  return {
    bucket: `${tier}:${method}`,
    burst: TIER_BURSTS[tier],
    interval: TIER_INTERVALS[tier],
  };
};

export const pageLimit = (
  method: SlackMethod,
  listed: boolean,
  asked: number
) =>
  !listed && UNLISTED_METHODS.has(method)
    ? Math.min(asked, UNLISTED_PAGE_LIMIT)
    : asked;
