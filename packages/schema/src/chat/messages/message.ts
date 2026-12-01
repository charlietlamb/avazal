import { Schema } from "effect";
import { AgentIdentityId } from "../../agents/identity";
import { Task, TaskField } from "../../tasks/tasks";
import {
  ChatProviderId,
  ConversationId,
  type ExternalId,
  SlackAppId,
  SlackBotId,
  SlackChannelId,
  SlackFileId,
  SlackMemberId,
  SlackMessageId,
  SlackThreadRootId,
} from "../ids";
import { RichText } from "./rich-text";

export const ImageSize = Schema.Struct({
  width: Schema.Int,
  height: Schema.Int,
});

export const FilePreview = Schema.String.pipe(
  Schema.startsWith("data:image/jpeg;base64,"),
  Schema.maxLength(8192)
);

export const Unfurl = Schema.TaggedStruct("Unfurl", {
  url: Schema.String,
  title: Schema.NullOr(Schema.String),
  text: Schema.NullOr(Schema.String),
  imageUrl: Schema.NullOr(Schema.String),
  imageSize: Schema.NullOr(ImageSize),
  service: Schema.NullOr(Schema.String),
  serviceIconUrl: Schema.NullOr(Schema.String),
  thumbUrl: Schema.optional(Schema.NullOr(Schema.String)),
  video: Schema.optional(Schema.Boolean),
});

export const MessageShare = Schema.TaggedStruct("MessageShare", {
  conversationExternalId: SlackChannelId,
  messageId: SlackMessageId,
  fileIds: Schema.optional(Schema.Array(SlackFileId)),
  preview: Schema.NullOr(
    Schema.Struct({
      authorName: Schema.NullOr(Schema.String),
      authorIconUrl: Schema.optional(Schema.NullOr(Schema.String)),
      text: Schema.String,
      blocks: Schema.optional(Schema.Array(Schema.Unknown)),
      inThread: Schema.optional(Schema.Boolean),
      replyCount: Schema.optional(Schema.NullOr(Schema.NonNegativeInt)),
    })
  ),
});

export const CardField = Schema.Struct({
  title: Schema.String,
  value: Schema.Union(Schema.String, RichText),
  short: Schema.Boolean,
});

export const Card = Schema.TaggedStruct("Card", {
  title: Schema.NullOr(Schema.String),
  titleUrl: Schema.NullOr(Schema.String),
  pretext: Schema.NullOr(RichText),
  text: Schema.NullOr(RichText),
  authorName: Schema.NullOr(Schema.String),
  authorIconUrl: Schema.NullOr(Schema.String),
  fields: Schema.Array(CardField),
  imageUrl: Schema.NullOr(Schema.String),
  thumbUrl: Schema.optional(Schema.NullOr(Schema.String)),
  footer: Schema.NullOr(Schema.String),
  footerIconUrl: Schema.optional(Schema.NullOr(Schema.String)),
  at: Schema.optional(Schema.NullOr(Schema.Date)),
  color: Schema.NullOr(Schema.String),
});

export const BlockFrame = Schema.Struct({
  source: Schema.NullOr(Schema.String),
  iconUrl: Schema.NullOr(Schema.String),
  color: Schema.NullOr(Schema.String),
});

export const ProviderBlocks = Schema.TaggedStruct("ProviderBlocks", {
  provider: ChatProviderId,
  payload: Schema.Unknown,
  frame: Schema.optional(Schema.NullOr(BlockFrame)),
});

export const TaskPreview = Schema.TaggedStruct("TaskPreview", {
  url: Schema.String,
  sourceId: SlackFileId,
  sourceTitle: Schema.NullOr(Schema.String),
  fields: Schema.Array(TaskField),
  task: Task,
});
export type TaskPreview = typeof TaskPreview.Type;

export const WorkObjectTag = Schema.Struct({
  label: Schema.String,
  color: Schema.NullOr(Schema.String),
});

export const WorkObjectValue = Schema.Union(
  Schema.TaggedStruct("Tags", { tags: Schema.Array(WorkObjectTag) }),
  Schema.TaggedStruct("Members", { memberIds: Schema.Array(SlackMemberId) }),
  Schema.TaggedStruct("Timestamp", { at: Schema.Date }),
  Schema.TaggedStruct("Text", { text: RichText })
);
export type WorkObjectValue = typeof WorkObjectValue.Type;

export const WorkObjectField = Schema.Struct({
  label: Schema.String,
  value: WorkObjectValue,
});
export type WorkObjectField = typeof WorkObjectField.Type;

export const WorkObjectAction = Schema.Struct({
  label: Schema.String,
  url: Schema.NullOr(Schema.String),
  tone: Schema.Literal("primary", "default", "danger"),
});
export type WorkObjectAction = typeof WorkObjectAction.Type;

export const WorkObject = Schema.TaggedStruct("WorkObject", {
  appId: Schema.NullOr(SlackAppId),
  url: Schema.NullOr(Schema.String),
  source: Schema.NullOr(Schema.String),
  title: Schema.String,
  subtitle: Schema.NullOr(Schema.String),
  fields: Schema.Array(WorkObjectField),
  actions: Schema.Array(WorkObjectAction),
  updatedAt: Schema.NullOr(Schema.Date),
});
export type WorkObject = typeof WorkObject.Type;

export const Attachment = Schema.Union(
  Unfurl,
  MessageShare,
  Card,
  ProviderBlocks,
  TaskPreview,
  WorkObject
).annotations({
  identifier: "MessageAttachment",
  description:
    "A link unfurl, shared message, card, app blocks, task preview or work object attached to a message.",
});
export type Attachment = typeof Attachment.Type;

export const FileMode = Schema.Literal(
  "hosted",
  "snippet",
  "canvas",
  "list",
  "remote",
  "huddle_notes"
);
export type FileMode = typeof FileMode.Type;

export const FileAccess = Schema.Literal("ok", "check");

export const ChatFile = Schema.Struct({
  id: SlackFileId,
  name: Schema.String,
  title: Schema.NullOr(Schema.String),
  mimeType: Schema.NullOr(Schema.String),
  fileType: Schema.NullOr(Schema.String),
  mode: FileMode,
  size: Schema.NullOr(Schema.NonNegativeInt),
  imageSize: Schema.NullOr(ImageSize),
  preview: Schema.optional(Schema.NullOr(FilePreview)),
  durationMs: Schema.optional(Schema.NullOr(Schema.NonNegativeInt)),
  editedAt: Schema.optional(Schema.NullOr(Schema.Date)),
  access: FileAccess,
  deletedAt: Schema.NullOr(Schema.Date),
});
export type ChatFile = typeof ChatFile.Type;

export const Reaction = Schema.Struct({
  emoji: Schema.String,
  count: Schema.NonNegativeInt,
  memberIds: Schema.Array(SlackMemberId),
  url: Schema.optional(Schema.String),
});
export type Reaction = typeof Reaction.Type;

export const MessageThread = Schema.Struct({
  rootId: SlackThreadRootId,
  replyCount: Schema.NonNegativeInt,
  replyMemberIds: Schema.Array(SlackMemberId),
  latestReplyAt: Schema.NullOr(Schema.Date),
  broadcast: Schema.Boolean,
  locked: Schema.Boolean,
});
export type MessageThread = typeof MessageThread.Type;

export const AppAuthor = Schema.Struct({
  appId: SlackAppId,
  name: Schema.String,
  iconUrl: Schema.NullOr(Schema.String),
  iconEmoji: Schema.NullOr(Schema.String),
  memberId: Schema.NullOr(SlackMemberId),
  botId: Schema.optional(SlackBotId),
  identityId: Schema.optional(AgentIdentityId),
});
export type AppAuthor = typeof AppAuthor.Type;

export const isReplier = (app: AppAuthor, replierId: string) =>
  app.memberId === replierId || app.botId === replierId;

export const MessageAuthor = Schema.Union(
  Schema.TaggedStruct("Member", {
    memberId: SlackMemberId,
    identityId: Schema.optional(AgentIdentityId),
  }),
  Schema.TaggedStruct("App", AppAuthor.fields),
  Schema.TaggedStruct("Unknown", {})
);
export type MessageAuthor = typeof MessageAuthor.Type;

export const replierOf = (author: MessageAuthor): ExternalId | null => {
  if (author._tag === "Member") {
    return author.memberId;
  }
  return author._tag === "App"
    ? (author.memberId ?? author.botId ?? null)
    : null;
};

export const MessageKind = Schema.Literal("message", "me", "system", "app");
export type MessageKind = typeof MessageKind.Type;

export const SystemEvent = Schema.Union(
  Schema.TaggedStruct("joined", {
    memberId: SlackMemberId,
    inviterId: Schema.NullOr(SlackMemberId),
  }),
  Schema.TaggedStruct("left", { memberId: SlackMemberId }),
  Schema.TaggedStruct("renamed", {
    oldName: Schema.String,
    name: Schema.String,
  }),
  Schema.TaggedStruct("topic", { topic: Schema.String }),
  Schema.TaggedStruct("purpose", { purpose: Schema.String }),
  Schema.TaggedStruct("pinned", { messageId: Schema.NullOr(SlackMessageId) }),
  Schema.TaggedStruct("huddle", {
    startedAt: Schema.Date,
    endedAt: Schema.NullOr(Schema.Date),
    memberIds: Schema.Array(SlackMemberId),
  }),
  Schema.TaggedStruct("archived", {}),
  Schema.TaggedStruct("unarchived", {}),
  Schema.TaggedStruct("unpinned", {}),
  Schema.TaggedStruct("converted", {
    to: Schema.Literal("private", "public"),
  }),
  Schema.TaggedStruct("posting", {}),
  Schema.TaggedStruct("tombstone", {}),
  Schema.TaggedStruct("unknown", { subtype: Schema.String })
);
export type SystemEvent = typeof SystemEvent.Type;

export const Restriction = Schema.Literal("plan", "ekm");
export type Restriction = typeof Restriction.Type;

export const MessageFields = Schema.Struct({
  id: SlackMessageId,
  sentAt: Schema.Date,
  author: MessageAuthor,
  kind: MessageKind,
  system: Schema.NullOr(SystemEvent),
  content: RichText,
  attachments: Schema.Array(Attachment),
  thread: Schema.NullOr(MessageThread),
  editedAt: Schema.NullOr(Schema.Date),
  restricted: Schema.NullOr(Restriction),
});
export type MessageFields = typeof MessageFields.Type;

export const ChatMessage = Schema.Struct({
  conversationId: ConversationId,
  ...MessageFields.fields,
  thread: Schema.NullOr(
    Schema.Struct({
      ...MessageThread.fields,
      following: Schema.Boolean,
      rootPreview: Schema.NullOr(Schema.String),
      replyApps: Schema.Array(AppAuthor),
    })
  ),
  files: Schema.Array(ChatFile),
  reactions: Schema.Array(Reaction),
  pinned: Schema.Boolean,
  deletedAt: Schema.NullOr(Schema.Date),
}).annotations({
  identifier: "ChatMessage",
  description:
    "A chat message with its author, content, thread, files and reactions.",
});
export type ChatMessage = typeof ChatMessage.Type;
