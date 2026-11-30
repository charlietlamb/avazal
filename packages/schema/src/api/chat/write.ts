import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
  Multipart,
} from "@effect/platform";
import { Schema } from "effect";
import {
  ChatRejected,
  ConversationPath,
  MessagePath,
  ReactionPath,
  WorkspacePath,
} from "../../chat/api/chat";
import { ChatLink } from "../../chat/api/read";
import {
  FileUploadTarget,
  FileUploadTargetRequest,
  ForwardRequest,
  MessageActionRequest,
  RecordSentRequest,
  ScheduledMessage,
  ScheduleMessageRequest,
  SendMessageRequest,
} from "../../chat/api/write";
import {
  FeaturedWorkflowCommand,
  FeaturedWorkflowList,
} from "../../chat/featured-workflows";
import { ExternalId } from "../../chat/ids";
import {
  ImportPlan,
  MessageImportBatch,
  MessageImported,
} from "../../chat/messages/import";
import { ChatMessage } from "../../chat/messages/message";
import { RichText } from "../../chat/messages/rich-text";
import {
  SlackDraftsImported,
  SlackDraftsSnapshot,
} from "../../chat/messages/slack-drafts";
import {
  SlackSavedImported,
  SlackSavedSnapshot,
} from "../../chat/messages/slack-saved";
import { UploadedFile } from "../../chat/messages/uploaded-file";
import { OperationHeaders } from "../../chat/operations/operation-result";
import { SidebarEdit } from "../../chat/sidebar/edits";
import {
  FollowedThreadsImported,
  FollowedThreadsSnapshot,
} from "../../chat/sidebar/followed-threads";
import {
  SidebarImported,
  SidebarSection,
  SlackSidebarSnapshot,
} from "../../chat/sidebar/sections";
import { Authentication } from "../authentication";

const FileUploadRequest = HttpApiSchema.MultipartStream(
  Schema.Struct({
    file: Multipart.SingleFileSchema,
    title: Schema.optional(Schema.String),
    snippetType: Schema.optional(Schema.String),
  })
);

export class ChatWriteApi extends HttpApiGroup.make("chatWrite")
  .add(
    HttpApiEndpoint.put(
      "mutateFeaturedWorkflows",
      "/v1/chat/conversations/:conversationId/featured-workflows"
    )
      .setHeaders(OperationHeaders)
      .setPath(ConversationPath)
      .setPayload(FeaturedWorkflowCommand)
      .addSuccess(FeaturedWorkflowList)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.post(
      "send",
      "/v1/chat/conversations/:conversationId/messages"
    )
      .setPath(ConversationPath)
      .setPayload(SendMessageRequest)
      .addSuccess(ChatMessage, { status: 201 })
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.post(
      "recordSent",
      "/v1/chat/conversations/:conversationId/messages/sent"
    )
      .setPath(ConversationPath)
      .setPayload(RecordSentRequest)
      .addSuccess(ChatMessage, { status: 201 })
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.patch(
      "edit",
      "/v1/chat/conversations/:conversationId/messages/:messageId"
    )
      .setPath(MessagePath)
      .setPayload(Schema.Struct({ content: RichText }))
      .addSuccess(ChatMessage)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.del(
      "remove",
      "/v1/chat/conversations/:conversationId/messages/:messageId"
    )
      .setPath(MessagePath)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.put(
      "react",
      "/v1/chat/conversations/:conversationId/messages/:messageId/reactions/:emoji"
    )
      .setPath(ReactionPath)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.del(
      "unreact",
      "/v1/chat/conversations/:conversationId/messages/:messageId/reactions/:emoji"
    )
      .setPath(ReactionPath)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.put(
      "pin",
      "/v1/chat/conversations/:conversationId/messages/:messageId/pin"
    )
      .setPath(MessagePath)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.del(
      "unpin",
      "/v1/chat/conversations/:conversationId/messages/:messageId/pin"
    )
      .setPath(MessagePath)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.get(
      "link",
      "/v1/chat/conversations/:conversationId/messages/:messageId/link"
    )
      .setPath(MessagePath)
      .addSuccess(ChatLink)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.post(
      "forward",
      "/v1/chat/conversations/:conversationId/messages/:messageId/forward"
    )
      .setPath(MessagePath)
      .setPayload(ForwardRequest)
      .addSuccess(ChatMessage, { status: 201 })
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.post(
      "action",
      "/v1/chat/conversations/:conversationId/messages/:messageId/actions"
    )
      .setPath(MessagePath)
      .setPayload(MessageActionRequest)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.post(
      "schedule",
      "/v1/chat/conversations/:conversationId/scheduled"
    )
      .setHeaders(OperationHeaders)
      .setPath(ConversationPath)
      .setPayload(ScheduleMessageRequest)
      .addSuccess(ScheduledMessage, { status: 201 })
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.get(
      "scheduled",
      "/v1/chat/workspaces/:workspaceId/scheduled"
    )
      .setPath(WorkspacePath)
      .addSuccess(Schema.Array(ScheduledMessage))
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.del(
      "unschedule",
      "/v1/chat/conversations/:conversationId/scheduled/:scheduledId"
    )
      .setHeaders(OperationHeaders)
      .setPath(
        Schema.Struct({ ...ConversationPath.fields, scheduledId: ExternalId })
      )
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.put(
      "importFollowedThreads",
      "/v1/chat/workspaces/:workspaceId/followed-threads"
    )
      .setPath(WorkspacePath)
      .setPayload(FollowedThreadsSnapshot)
      .addSuccess(FollowedThreadsImported)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.put(
      "importSlackSaved",
      "/v1/chat/workspaces/:workspaceId/slack-saved"
    )
      .setPath(WorkspacePath)
      .setPayload(SlackSavedSnapshot)
      .addSuccess(SlackSavedImported)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.put(
      "importSlackDrafts",
      "/v1/chat/workspaces/:workspaceId/slack-drafts"
    )
      .setPath(WorkspacePath)
      .setPayload(SlackDraftsSnapshot)
      .addSuccess(SlackDraftsImported)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.put(
      "importSidebarSections",
      "/v1/chat/workspaces/:workspaceId/sidebar-import"
    )
      .setPath(WorkspacePath)
      .setPayload(SlackSidebarSnapshot)
      .addSuccess(SidebarImported)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.patch(
      "editSidebarSections",
      "/v1/chat/workspaces/:workspaceId/sidebar-sections"
    )
      .setPath(WorkspacePath)
      .setPayload(SidebarEdit)
      .addSuccess(Schema.Array(SidebarSection))
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.post(
      "resetSidebarSections",
      "/v1/chat/workspaces/:workspaceId/sidebar-import/reset"
    )
      .setPath(WorkspacePath)
      .addSuccess(SidebarImported)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.put(
      "importMessages",
      "/v1/chat/workspaces/:workspaceId/messages/import"
    )
      .setPath(WorkspacePath)
      .setPayload(MessageImportBatch)
      .addSuccess(MessageImported)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.get(
      "messageImportPlan",
      "/v1/chat/workspaces/:workspaceId/messages/import"
    )
      .setPath(WorkspacePath)
      .addSuccess(ImportPlan)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.post("upload", "/v1/chat/workspaces/:workspaceId/files")
      .setPath(WorkspacePath)
      .setPayload(FileUploadRequest)
      .addSuccess(UploadedFile, { status: 201 })
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.post(
      "uploadTarget",
      "/v1/chat/workspaces/:workspaceId/files/target"
    )
      .setPath(WorkspacePath)
      .setPayload(FileUploadTargetRequest)
      .addSuccess(FileUploadTarget)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .middleware(Authentication) {}
