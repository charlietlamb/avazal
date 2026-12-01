import { Schema } from "effect";
import { Conversation, Member } from "../chat";
import { SlackMemberId } from "../ids";

export const DirectoryChannel = Schema.Struct({
  conversation: Conversation,
  memberCount: Schema.NonNegativeInt,
  joined: Schema.Boolean,
});
export type DirectoryChannel = typeof DirectoryChannel.Type;

export const ChannelDirectory = Schema.Struct({
  channels: Schema.Array(DirectoryChannel),
});
export type ChannelDirectory = typeof ChannelDirectory.Type;

export const ChannelName = Schema.String.pipe(
  Schema.pattern(/^[a-z0-9][a-z0-9_-]{0,79}$/)
);

export const CreateChannelRequest = Schema.Struct({
  name: ChannelName,
  private: Schema.optionalWith(Schema.Boolean, { default: () => false }),
  purpose: Schema.optional(Schema.String),
});
export type CreateChannelRequest = typeof CreateChannelRequest.Type;

export const UpdateConversationRequest = Schema.Struct({
  name: Schema.optional(ChannelName),
  topic: Schema.optional(Schema.String),
  purpose: Schema.optional(Schema.String),
});
export type UpdateConversationRequest = typeof UpdateConversationRequest.Type;

export const ConversationAction = Schema.Literal(
  "join",
  "leave",
  "archive",
  "unarchive",
  "close"
);
export type ConversationAction = typeof ConversationAction.Type;

export const ConversationMembers = Schema.Struct({
  members: Schema.Array(Member),
});
export type ConversationMembers = typeof ConversationMembers.Type;

export const MemberIdsRequest = Schema.Struct({
  memberIds: Schema.Array(SlackMemberId)
    .pipe(Schema.minItems(1))
    .annotations({ description: "Slack member ids from people_list." }),
});
export type MemberIdsRequest = typeof MemberIdsRequest.Type;
