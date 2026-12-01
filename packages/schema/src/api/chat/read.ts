import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import {
  ChatRejected,
  ConversationPath,
  MessageLimit,
  MessagePath,
  WorkspacePath,
  WorkspaceQuery,
} from "../../chat/api/chat";
import {
  ActivityPage,
  ActivityTab,
  ChatLink,
  ConversationDetail,
  ConversationLinkQuery,
  MessagePage,
  PagesRequest,
  PagesResponse,
  SidebarPage,
  SidebarScope,
  ThreadPage,
  ThreadPagesRequest,
  ThreadPagesResponse,
  ThreadsPage,
  ThreadsQuery,
} from "../../chat/api/read";
import { ChatEmoji } from "../../chat/chat";
import { FeaturedWorkflowList } from "../../chat/featured-workflows";
import { ExternalId, SlackFileId } from "../../chat/ids";
import { Authentication } from "../authentication";

export class ChatReadApi extends HttpApiGroup.make("chatRead")
  .add(
    HttpApiEndpoint.get(
      "featuredWorkflows",
      "/v1/chat/conversations/:conversationId/featured-workflows"
    )
      .setPath(ConversationPath)
      .addSuccess(FeaturedWorkflowList)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.get("sidebar", "/v1/chat/sidebar")
      .setUrlParams(
        Schema.Struct({
          ...WorkspaceQuery.fields,
          scope: Schema.optional(SidebarScope),
        })
      )
      .addSuccess(SidebarPage)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get(
      "conversation",
      "/v1/chat/conversations/:conversationId"
    )
      .setPath(ConversationPath)
      .addSuccess(ConversationDetail)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get(
      "messages",
      "/v1/chat/conversations/:conversationId/messages"
    )
      .setPath(ConversationPath)
      .setUrlParams(
        Schema.Struct({
          before: Schema.optional(ExternalId),
          after: Schema.optional(ExternalId),
          around: Schema.optional(ExternalId),
          limit: Schema.optional(MessageLimit),
        })
      )
      .addSuccess(MessagePage)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.post("pages", "/v1/chat/workspaces/:workspaceId/pages")
      .setPath(WorkspacePath)
      .setPayload(PagesRequest)
      .addSuccess(PagesResponse)
  )
  .add(
    HttpApiEndpoint.post(
      "threadPages",
      "/v1/chat/workspaces/:workspaceId/threads"
    )
      .setPath(WorkspacePath)
      .setPayload(ThreadPagesRequest)
      .addSuccess(ThreadPagesResponse)
  )
  .add(
    HttpApiEndpoint.get(
      "replies",
      "/v1/chat/conversations/:conversationId/messages/:messageId/replies"
    )
      .setPath(MessagePath)
      .addSuccess(ThreadPage)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get("activity", "/v1/chat/activity")
      .setUrlParams(
        Schema.Struct({
          ...WorkspaceQuery.fields,
          tab: Schema.optionalWith(ActivityTab, { default: () => "all" }),
        })
      )
      .addSuccess(ActivityPage)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get("threads", "/v1/chat/threads")
      .setUrlParams(ThreadsQuery)
      .addSuccess(ThreadsPage)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get("emoji", "/v1/chat/workspaces/:workspaceId/emoji")
      .setPath(WorkspacePath)
      .addSuccess(Schema.Array(ChatEmoji))
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get(
      "file",
      "/v1/chat/workspaces/:workspaceId/files/:fileId"
    )
      .setPath(Schema.Struct({ ...WorkspacePath.fields, fileId: SlackFileId }))
      .setUrlParams(
        Schema.Struct({
          variant: Schema.optionalWith(Schema.Literal("thumb", "full"), {
            default: () => "full",
          }),
          download: Schema.optional(Schema.Literal("1")),
        })
      )
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.get(
      "conversationLink",
      "/v1/chat/conversations/:conversationId/link"
    )
      .setPath(ConversationPath)
      .setUrlParams(ConversationLinkQuery)
      .addSuccess(ChatLink)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get(
      "workspaceLink",
      "/v1/chat/workspaces/:workspaceId/link"
    )
      .setPath(WorkspacePath)
      .addSuccess(ChatLink)
      .addError(HttpApiError.NotFound)
  )
  .middleware(Authentication) {}
