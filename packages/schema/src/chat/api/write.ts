import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
  Multipart,
} from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "../../authentication";
import {
  FeaturedWorkflowCommand,
  FeaturedWorkflowList,
} from "../featured-workflows";
import { ConversationId, ExternalId } from "../ids";
import {
  ImportPlan,
  MessageImportBatch,
  MessageImported,
} from "../messages/import";
import { ChatMessage } from "../messages/message";
import { RichText } from "../messages/rich-text";
import {
  SlackDraftsImported,
  SlackDraftsSnapshot,
} from "../messages/slack-drafts";
import {
  SlackSavedImported,
  SlackSavedSnapshot,
} from "../messages/slack-saved";
import { UploadedFile } from "../messages/uploaded-file";
import { OperationHeaders } from "../operations/operation-result";
import { SidebarEdit } from "../sidebar/edits";
import {
  FollowedThreadsImported,
  FollowedThreadsSnapshot,
} from "../sidebar/followed-threads";
import {
  SidebarImported,
  SidebarSection,
  SlackSidebarSnapshot,
} from "../sidebar/sections";
import {
  ChatRejected,
  ConversationPath,
  MessagePath,
  ReactionPath,
  WorkspacePath,
} from "./chat";
import { ChatLink } from "./read";

export const SendMessageRequest = Schema.Struct({
  content: RichText,
  threadRootId: Schema.optional(ExternalId),
  broadcast: Schema.optionalWith(Schema.Boolean, { default: () => false }),
  fileIds: Schema.optionalWith(Schema.Array(ExternalId), {
    default: () => [],
  }),
});
export type SendMessageRequest = typeof SendMessageRequest.Type;

export const RecordSentRequest = Schema.Struct({
  message: Schema.Unknown,
});
export type RecordSentRequest = typeof RecordSentRequest.Type;

export const ScheduleMessageRequest = Schema.Struct({
  ...SendMessageRequest.fields,
  sendAt: Schema.Date,
});
export type ScheduleMessageRequest = typeof ScheduleMessageRequest.Type;

export const ScheduledMessage = Schema.Struct({
  id: ExternalId,
  conversationId: ConversationId,
  threadRootId: Schema.NullOr(ExternalId),
  threadUnknown: Schema.optional(Schema.Boolean),
  sendAt: Schema.Date,
  content: RichText,
});
export type ScheduledMessage = typeof ScheduledMessage.Type;

export const FileUploadRequest = HttpApiSchema.MultipartStream(
  Schema.Struct({
    file: Multipart.SingleFileSchema,
    title: Schema.optional(Schema.String),
    snippetType: Schema.optional(Schema.String),
  })
);

export const FileUploadTargetRequest = Schema.Struct({
  name: Schema.NonEmptyString,
  size: Schema.Int.pipe(Schema.positive()),
});
export type FileUploadTargetRequest = typeof FileUploadTargetRequest.Type;

export const FileUploadTarget = Schema.Struct({
  fileId: ExternalId,
  uploadUrl: Schema.String,
});
export type FileUploadTarget = typeof FileUploadTarget.Type;

export const MessageActionRequest = Schema.Struct({
  actionId: Schema.String,
  blockId: Schema.NullOr(Schema.String),
  value: Schema.NullOr(Schema.String),
});
export type MessageActionRequest = typeof MessageActionRequest.Type;

export const ForwardRequest = Schema.Struct({
  conversationId: ConversationId,
  note: Schema.NullOr(RichText),
});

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
