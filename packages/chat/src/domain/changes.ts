import {
  ChatEmoji,
  ChatOrg,
  ConversationFields,
  MemberFields,
  PresenceState,
  ThreadStateSource,
  Usergroup,
} from "@avazal/schema/chat/chat";
import { ExternalId } from "@avazal/schema/chat/ids";
import { ChatFile, MessageFields } from "@avazal/schema/chat/messages/message";
import { ThreadRead } from "@avazal/schema/chat/sidebar/followed-threads";
import { Schema } from "effect";

const MessageRef = {
  conversationId: ExternalId,
  messageId: ExternalId,
};

const ReactionRef = {
  ...MessageRef,
  emoji: Schema.String,
  memberId: ExternalId,
  at: Schema.Date,
};

export const IncomingMessage = Schema.Struct({
  ...MessageFields.fields,
  clientMessageId: Schema.optional(Schema.String),
  fileIds: Schema.Array(ExternalId),
  pinned: Schema.optional(Schema.Boolean),
});
export type IncomingMessage = typeof IncomingMessage.Type;

export const MessageUpserted = Schema.TaggedStruct("MessageUpserted", {
  conversationId: ExternalId,
  message: IncomingMessage,
});

export const MessageGlimpsed = Schema.TaggedStruct("MessageGlimpsed", {
  conversationId: ExternalId,
  message: IncomingMessage,
});

export const MessageDeleted = Schema.TaggedStruct("MessageDeleted", {
  ...MessageRef,
  deletedAt: Schema.Date,
});

export const MessagePinned = Schema.TaggedStruct("MessagePinned", {
  ...MessageRef,
  pinned: Schema.Boolean,
});

export const ReactionAdded = Schema.TaggedStruct("ReactionAdded", ReactionRef);

export const ReactionRemoved = Schema.TaggedStruct(
  "ReactionRemoved",
  ReactionRef
);

export const ReactionsReplaced = Schema.TaggedStruct("ReactionsReplaced", {
  ...MessageRef,
  reactions: Schema.Array(
    Schema.Struct({
      emoji: Schema.String,
      memberIds: Schema.Array(ExternalId),
      url: Schema.optional(Schema.String),
    })
  ),
});

export const ConversationUpserted = Schema.TaggedStruct(
  "ConversationUpserted",
  { conversation: ConversationFields }
);

export const ConversationRemoved = Schema.TaggedStruct("ConversationRemoved", {
  conversationId: ExternalId,
});

export const ConversationMembersSet = Schema.TaggedStruct(
  "ConversationMembersSet",
  { conversationId: ExternalId, memberIds: Schema.Array(ExternalId) }
);

export const ConversationMemberSet = Schema.TaggedStruct(
  "ConversationMemberSet",
  {
    conversationId: ExternalId,
    memberId: ExternalId,
    present: Schema.Boolean,
  }
);

export const MembershipSet = Schema.TaggedStruct("MembershipSet", {
  conversationId: ExternalId,
  memberId: ExternalId,
  state: Schema.Literal("joined", "left"),
  muted: Schema.optional(Schema.Boolean),
  closed: Schema.optional(Schema.Boolean),
  at: Schema.Date,
});

export const MutedSet = Schema.TaggedStruct("MutedSet", {
  memberId: ExternalId,
  conversationIds: Schema.Array(ExternalId),
});

export const ReadCursorSet = Schema.TaggedStruct("ReadCursorSet", {
  conversationId: ExternalId,
  memberId: ExternalId,
  messageId: ExternalId,
  at: Schema.Date,
  rewind: Schema.Boolean,
});

export const ThreadStateSet = Schema.TaggedStruct("ThreadStateSet", {
  conversationId: ExternalId,
  rootId: ExternalId,
  memberId: ExternalId,
  following: Schema.optional(Schema.Boolean),
  lastRead: Schema.NullOr(ThreadRead),
  rewind: Schema.Boolean,
  source: ThreadStateSource,
});

export const MemberUpserted = Schema.TaggedStruct("MemberUpserted", {
  member: MemberFields,
});

export const OrgUpserted = Schema.TaggedStruct("OrgUpserted", {
  org: ChatOrg,
});

export const EmojiChanged = Schema.TaggedStruct("EmojiChanged", {
  added: Schema.Array(ChatEmoji),
  preserveExisting: Schema.optional(Schema.Boolean),
  removed: Schema.Array(Schema.String),
});

export const FileSource = Schema.Struct({
  url: Schema.NullOr(Schema.String),
  thumbUrl: Schema.NullOr(Schema.String),
});

export type FileSource = typeof FileSource.Type;

export const FileUpserted = Schema.TaggedStruct("FileUpserted", {
  file: ChatFile,
  source: FileSource,
});

export const FileDeleted = Schema.TaggedStruct("FileDeleted", {
  fileId: ExternalId,
  deletedAt: Schema.Date,
});

const DndSchedule = Schema.Struct({ start: Schema.Date, end: Schema.Date });

export const PresenceSeen = Schema.TaggedStruct("PresenceSeen", {
  memberId: ExternalId,
  state: Schema.optional(PresenceState),
  inCall: Schema.optional(Schema.Boolean),
  dndUntil: Schema.optional(Schema.NullOr(Schema.Date)),
  dndSchedule: Schema.optional(Schema.NullOr(DndSchedule)),
  at: Schema.Date,
});

export const UsergroupsSet = Schema.TaggedStruct("UsergroupsSet", {
  usergroups: Schema.Array(Usergroup),
});

export const WorkspaceRevoked = Schema.TaggedStruct("WorkspaceRevoked", {
  reason: Schema.String,
});

export const ChatChange = Schema.Union(
  MessageUpserted,
  MessageGlimpsed,
  MessageDeleted,
  MessagePinned,
  ReactionAdded,
  ReactionRemoved,
  ReactionsReplaced,
  ConversationUpserted,
  ConversationRemoved,
  ConversationMembersSet,
  ConversationMemberSet,
  MembershipSet,
  MutedSet,
  ReadCursorSet,
  ThreadStateSet,
  MemberUpserted,
  OrgUpserted,
  EmojiChanged,
  FileUpserted,
  FileDeleted,
  PresenceSeen,
  UsergroupsSet,
  WorkspaceRevoked
);
export type ChatChange = typeof ChatChange.Type;
export type ChatChangeOf<Tag extends ChatChange["_tag"]> = Extract<
  ChatChange,
  { readonly _tag: Tag }
>;

export const conversationRefs = (change: ChatChange): readonly string[] => {
  switch (change._tag) {
    case "ConversationUpserted":
      return [change.conversation.externalId];
    case "MutedSet":
      return change.conversationIds;
    case "MemberUpserted":
    case "OrgUpserted":
    case "EmojiChanged":
    case "FileUpserted":
    case "FileDeleted":
    case "PresenceSeen":
    case "UsergroupsSet":
    case "WorkspaceRevoked":
      return [];
    default:
      return [change.conversationId];
  }
};
