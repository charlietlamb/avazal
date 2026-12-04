import { Schema } from "effect";
import { TaskChange } from "../tasks/task-change";
import {
  ChatAccountId,
  ChatProviderId,
  ChatWorkspaceId,
  ConversationId,
  describedExternalId,
  ExternalId,
  SlackAppId,
  SlackChannelId,
  SlackFileId,
  SlackListItemId,
  SlackMemberId,
  SlackMessageId,
  SlackOrgId,
  SlackThreadRootId,
  SlackUsergroupId,
} from "./ids";
import { ChatOperations } from "./operations/operations";

export const PresenceSupport = Schema.Literal(
  "poll-one",
  "poll-batch",
  "subscription",
  "avazal-only"
);

export const ChatCapabilities = Schema.Struct({
  presence: PresenceSupport,
  typing: Schema.Literal("avazal-only", "provider"),
  readState: Schema.Literal("write+poll", "avazal-only"),
  threadReadState: Schema.Literal("avazal-only", "provider", "none"),
  threads: Schema.Literal("all-conversations", "channels-only"),
  customEmoji: Schema.Boolean,
  scheduleSend: Schema.Boolean,
  pins: Schema.Boolean,
  bookmarks: Schema.Boolean,
  canvases: Schema.Boolean,
  lists: Schema.Boolean,
  huddles: Schema.Boolean,
  linkOut: Schema.NullOr(Schema.Struct({ label: Schema.String })),
});
export type ChatCapabilities = typeof ChatCapabilities.Type;

export const WorkspacePlan = Schema.Literal("free", "paid");
export const WorkspaceStatus = Schema.Literal(
  "connecting",
  "live",
  "disconnected"
);
export type WorkspaceStatus = typeof WorkspaceStatus.Type;

const HISTORY_DAYS = [30, 90, 365] as const;
export const DEFAULT_HISTORY_DAYS = 90;
export const ALL_HISTORY = "all" as const;
export const ALL_HISTORY_STORED_DAYS = 36_500 as const;
export const HistoryDays = Schema.Union(
  Schema.Literal(...HISTORY_DAYS),
  Schema.Literal(ALL_HISTORY)
);
export type HistoryDays = typeof HistoryDays.Type;

export const StoredHistoryDays = Schema.Union(
  Schema.Literal(...HISTORY_DAYS),
  Schema.transform(
    Schema.Literal(ALL_HISTORY_STORED_DAYS),
    Schema.Literal(ALL_HISTORY),
    {
      strict: true,
      decode: () => ALL_HISTORY,
      encode: () => ALL_HISTORY_STORED_DAYS,
    }
  )
);

export const ImportMode = Schema.Literal("all", "selected");
export type ImportMode = typeof ImportMode.Type;

export const defaultImportMode = (canManageImport: boolean): ImportMode =>
  canManageImport ? "selected" : "all";

export const Workspace = Schema.Struct({
  id: ChatWorkspaceId,
  provider: ChatProviderId,
  externalId: describedExternalId(
    "Slack's team id for the workspace, such as T0123ABCD."
  ),
  name: Schema.String,
  domain: Schema.NullOr(Schema.String),
  iconUrl: Schema.NullOr(Schema.String),
  plan: Schema.NullOr(WorkspacePlan),
  status: WorkspaceStatus,
  statusReason: Schema.NullOr(Schema.String),
  capabilities: ChatCapabilities,
  ownAppId: Schema.NullOr(SlackAppId),
  historyDays: HistoryDays,
});
export type Workspace = typeof Workspace.Type;

export const ChatAccountStatus = Schema.Literal("active", "reauth", "revoked");
export type ChatAccountStatus = typeof ChatAccountStatus.Type;

export const ChatAccount = Schema.Struct({
  id: ChatAccountId,
  workspaceId: ChatWorkspaceId,
  memberId: SlackMemberId,
  status: ChatAccountStatus,
  operations: Schema.optional(ChatOperations),
});
export type ChatAccount = typeof ChatAccount.Type;

export const ConversationKind = Schema.Literal(
  "channel",
  "private",
  "dm",
  "group",
  "self"
);
export type ConversationKind = typeof ConversationKind.Type;

export const SharedState = Schema.Literal("none", "external", "pending");
export type SharedState = typeof SharedState.Type;

export const ConversationTab = Schema.Struct({
  kind: Schema.Literal("canvas", "list", "files", "pins"),
  label: Schema.String,
  fileId: Schema.NullOr(SlackFileId),
});
export type ConversationTab = typeof ConversationTab.Type;

export const Huddle = Schema.Struct({
  startedAt: Schema.Date,
  memberIds: Schema.Array(SlackMemberId),
});
export type Huddle = typeof Huddle.Type;

export const ConversationProperties = Schema.Struct({
  isGeneral: Schema.optional(Schema.Boolean),
  postingRestricted: Schema.Boolean,
  threadsRestricted: Schema.Boolean,
  tabs: Schema.Array(ConversationTab),
  huddle: Schema.NullOr(Huddle),
});
export type ConversationProperties = typeof ConversationProperties.Type;

export const ConversationFields = Schema.Struct({
  externalId: SlackChannelId,
  kind: ConversationKind,
  name: Schema.NullOr(Schema.String),
  topic: Schema.NullOr(Schema.String),
  purpose: Schema.NullOr(Schema.String),
  dmMemberId: Schema.NullOr(SlackMemberId),
  shared: SharedState,
  archived: Schema.Boolean,
  readOnly: Schema.Boolean,
  ...ConversationProperties.fields,
  createdBy: Schema.optional(Schema.NullOr(SlackMemberId)),
  createdAt: Schema.optional(Schema.NullOr(Schema.Date)),
});
export type ConversationFields = typeof ConversationFields.Type;

export const Conversation = Schema.Struct({
  id: ConversationId,
  workspaceId: ChatWorkspaceId,
  ...ConversationFields.fields,
  latestMessageAt: Schema.NullOr(Schema.Date),
  preview: Schema.optional(Schema.Boolean),
}).annotations({
  identifier: "Conversation",
  description: "A channel, DM or group DM in a chat workspace.",
});
export type Conversation = typeof Conversation.Type;

export const MemberKind = Schema.Literal("person", "bot", "app", "system");
export type MemberKind = typeof MemberKind.Type;

export const MemberStatus = Schema.Struct({
  emoji: Schema.NullOr(Schema.String),
  text: Schema.String,
  expiresAt: Schema.NullOr(Schema.Date),
});
export type MemberStatus = typeof MemberStatus.Type;

export const ProfileField = Schema.Struct({
  label: Schema.String,
  value: Schema.String,
});

export const AvatarImage = Schema.Struct({
  url: Schema.String,
  width: Schema.Number,
});
export type AvatarImage = typeof AvatarImage.Type;

export const MemberFields = Schema.Struct({
  externalId: SlackMemberId,
  orgExternalId: Schema.NullOr(SlackOrgId),
  kind: MemberKind,
  appId: Schema.optional(SlackAppId),
  name: Schema.String,
  displayName: Schema.NullOr(Schema.String),
  title: Schema.NullOr(Schema.String),
  email: Schema.NullOr(Schema.String),
  avatarUrl: Schema.NullOr(Schema.String),
  avatarImages: Schema.optionalWith(Schema.Array(AvatarImage), {
    default: () => [],
  }),
  timeZone: Schema.NullOr(Schema.String),
  pronouns: Schema.NullOr(Schema.String),
  fields: Schema.Array(ProfileField),
  status: Schema.NullOr(MemberStatus),
  deleted: Schema.Boolean,
  guest: Schema.Boolean,
  admin: Schema.Boolean,
});
export type MemberFields = typeof MemberFields.Type;

export const Member = Schema.Struct({
  workspaceId: ChatWorkspaceId,
  ...MemberFields.fields,
}).annotations({
  identifier: "ChatMember",
  description: "A person or bot in a chat workspace with their profile.",
});
export type Member = typeof Member.Type;

export const ChatOrg = Schema.Struct({
  externalId: SlackOrgId,
  name: Schema.String,
  domain: Schema.NullOr(Schema.String),
  iconUrl: Schema.NullOr(Schema.String),
  isHome: Schema.Boolean,
});
export type ChatOrg = typeof ChatOrg.Type;

export const ChatEmoji = Schema.Struct({
  name: Schema.String,
  url: Schema.NullOr(Schema.String),
  aliasFor: Schema.NullOr(Schema.String),
});
export type ChatEmoji = typeof ChatEmoji.Type;

export const ThreadStateSource = Schema.Literal("provider", "avazal");
export type ThreadStateSource = typeof ThreadStateSource.Type;

export const ReadCursor = Schema.Struct({
  conversationId: ConversationId,
  messageId: SlackMessageId,
  at: Schema.Date,
  threadRootId: Schema.optional(SlackThreadRootId),
});
export type ReadCursor = typeof ReadCursor.Type;

export const PresenceState = Schema.Literal("active", "away", "unknown");
export type PresenceState = typeof PresenceState.Type;

export const Presence = Schema.Struct({
  memberId: SlackMemberId,
  state: PresenceState,
  source: Schema.Literal("avazal", "provider"),
  inCall: Schema.Boolean,
  dndUntil: Schema.NullOr(Schema.Date),
  checkedAt: Schema.Date,
});
export type Presence = typeof Presence.Type;

export const ChatHint = Schema.Union(
  Schema.TaggedStruct("Changed", {
    workspaceId: ChatWorkspaceId,
    seq: Schema.Number,
  }),
  Schema.TaggedStruct("Resync", {})
);
export type ChatHint = typeof ChatHint.Type;

const conversationEvent = <Tag extends string>(tag: Tag) =>
  Schema.TaggedStruct(tag, { conversationId: ConversationId });

const messageEvent = <Tag extends string>(tag: Tag) =>
  Schema.TaggedStruct(tag, {
    conversationId: ConversationId,
    messageId: SlackMessageId,
  });

export const ChatFeedEvent = Schema.Union(
  messageEvent("message.upserted"),
  messageEvent("message.deleted"),
  messageEvent("reactions.changed"),
  Schema.TaggedStruct("thread.changed", {
    conversationId: ConversationId,
    rootId: SlackThreadRootId,
  }),
  conversationEvent("conversation.changed"),
  conversationEvent("conversation.removed"),
  Schema.TaggedStruct("membership.changed", {
    conversationId: ConversationId,
    accountId: ChatAccountId,
  }),
  Schema.TaggedStruct("read.changed", {
    conversationId: ConversationId,
    accountId: ChatAccountId,
  }),
  Schema.TaggedStruct("member.changed", { memberId: SlackMemberId }),
  Schema.TaggedStruct("org.changed", { orgId: ExternalId }),
  Schema.TaggedStruct("emoji.changed", {}),
  Schema.TaggedStruct("file.changed", { fileId: SlackFileId }),
  Schema.TaggedStruct("task.changed", {
    fileId: SlackFileId,
    itemId: SlackListItemId,
    change: TaskChange,
    actorId: Schema.NullOr(SlackMemberId),
    assigneeIds: Schema.Array(ExternalId),
    creatorId: Schema.NullOr(ExternalId),
  }),
  Schema.TaggedStruct("presence.changed", { memberId: SlackMemberId }),
  Schema.TaggedStruct("sidebar.changed", { accountId: ChatAccountId }),
  Schema.TaggedStruct("workspace.changed", { status: WorkspaceStatus })
);
export type ChatFeedEvent = typeof ChatFeedEvent.Type;

export const StoredChatEvent = Schema.Struct({
  seq: Schema.Number,
  conversationId: Schema.NullOr(ConversationId),
  event: ChatFeedEvent,
  createdAt: Schema.Date,
});
export type StoredChatEvent = typeof StoredChatEvent.Type;

export const Usergroup = Schema.Struct({
  disabled: Schema.optional(Schema.Boolean),
  externalId: SlackUsergroupId,
  handle: Schema.String,
  name: Schema.String,
  description: Schema.NullOr(Schema.String),
  memberIds: Schema.Array(SlackMemberId),
});
export type Usergroup = typeof Usergroup.Type;
