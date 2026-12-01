import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import {
  ChannelDirectory,
  ConversationAction,
  ConversationMembers,
  CreateChannelRequest,
  MemberIdsRequest,
  UpdateConversationRequest,
} from "../../chat/api/channels";
import { ChatRejected } from "../../chat/api/chat";
import { ConversationDetail } from "../../chat/api/read";
import { Conversation } from "../../chat/chat";
import { ChatWorkspaceId, ConversationId, SlackMemberId } from "../../chat/ids";
import { OperationHeaders } from "../../chat/operations/operation-result";
import { Authentication } from "../authentication";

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
        Schema.Struct({ ...ConversationPath.fields, memberId: SlackMemberId })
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
