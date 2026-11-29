import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "../../authentication";
import { Conversation, Member } from "../chat";
import { ChatWorkspaceId, ConversationId, ExternalId } from "../ids";
import { OperationHeaders } from "../operations/operation-result";
import { ChatRejected } from "./chat";
import { ConversationDetail } from "./read";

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
  memberIds: Schema.Array(ExternalId).pipe(Schema.minItems(1)),
});
export type MemberIdsRequest = typeof MemberIdsRequest.Type;

const WorkspacePath = Schema.Struct({ workspaceId: ChatWorkspaceId });
const ConversationPath = Schema.Struct({ conversationId: ConversationId });

export class ChatChannelsApi extends HttpApiGroup.make("chatChannels")
  .add(
    HttpApiEndpoint.get(
      "directory",
      "/v1/chat/workspaces/:workspaceId/conversations"
    )
      .setPath(WorkspacePath)
      .setUrlParams(Schema.Struct({ query: Schema.optional(Schema.String) }))
      .addSuccess(ChannelDirectory)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.post(
      "create",
      "/v1/chat/workspaces/:workspaceId/conversations"
    )
      .setPath(WorkspacePath)
      .setPayload(CreateChannelRequest)
      .addSuccess(Conversation, { status: 201 })
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.patch("update", "/v1/chat/conversations/:conversationId")
      .setPath(ConversationPath)
      .setPayload(UpdateConversationRequest)
      .addSuccess(ConversationDetail)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.post(
      "act",
      "/v1/chat/conversations/:conversationId/:action"
    )
      .setPath(
        Schema.Struct({
          ...ConversationPath.fields,
          action: ConversationAction,
        })
      )
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.get(
      "members",
      "/v1/chat/conversations/:conversationId/members"
    )
      .setPath(ConversationPath)
      .addSuccess(ConversationMembers)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.post(
      "invite",
      "/v1/chat/conversations/:conversationId/members"
    )
      .setHeaders(OperationHeaders)
      .setPath(ConversationPath)
      .setPayload(MemberIdsRequest)
      .addSuccess(ConversationMembers)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.del(
      "kick",
      "/v1/chat/conversations/:conversationId/members/:memberId"
    )
      .setPath(
        Schema.Struct({ ...ConversationPath.fields, memberId: ExternalId })
      )
      .addSuccess(ConversationMembers)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.post("openDm", "/v1/chat/workspaces/:workspaceId/dms")
      .setPath(WorkspacePath)
      .setPayload(MemberIdsRequest)
      .addSuccess(Conversation)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .middleware(Authentication) {}
