import { chatScope, orgScope } from "@avazal/crypto/scopes/scope";
import { sealedTable } from "@avazal/crypto/sealing/sealed-table";
import {
  chatConversation,
  chatDelivery,
  chatDraft,
  chatFile,
  chatMember,
  chatMessage,
  chatOperation,
  chatOrg,
  chatScheduledMetadata,
  chatSidebarImport,
  chatSidebarSection,
  chatTaskRow,
  chatTaskView,
  chatUsergroup,
  chatWorkspace,
  memberSettings,
  todoActivity,
  todoField,
  todoFieldValue,
  workItemAgentClaim,
} from "@avazal/db/schema";
import { ScheduleMessageRequest } from "@avazal/schema/chat/api/write";
import {
  AvatarImage,
  ConversationProperties,
  MemberStatus,
  ProfileField,
} from "@avazal/schema/chat/chat";
import {
  AppAuthor,
  Attachment,
  SystemEvent,
} from "@avazal/schema/chat/messages/message";
import { plainText, RichText } from "@avazal/schema/chat/messages/rich-text";
import { UploadedFile } from "@avazal/schema/chat/messages/uploaded-file";
import { Notice } from "@avazal/schema/chat/notices/notice";
import { OperationOutcome } from "@avazal/schema/chat/operations/operation-result";
import { SlackSidebarSnapshot } from "@avazal/schema/chat/sidebar/sections";
import { FieldType, FieldValueInput } from "@avazal/schema/tasks/tasks";
import { FieldChange } from "@avazal/schema/tasks/todo-activity";
import { Schema } from "effect";
import { linkTags } from "../../domain/messages/link-tags";

const OptionalText = Schema.NullOr(Schema.String);

export const ChatMessages = sealedTable(chatMessage, {
  scope: ["workspaceId", chatScope],
  rowId: ["conversationId", "externalId"],
  cells: {
    content: RichText,
    attachments: Schema.Array(Attachment),
    appProfile: Schema.NullOr(AppAuthor),
    system: Schema.NullOr(SystemEvent),
  },
  search: {
    from: ["content"],
    text: (cells) => [plainText(cells.content)],
    tags: (cells) => linkTags(cells.content),
  },
});

export const NoticeDeliveries = sealedTable(chatDelivery, {
  scope: ["noticeOrganizationId", orgScope],
  rowId: ["provider", "deliveryId"],
  cells: { noticePayload: Notice },
});

export const ChatConversations = sealedTable(chatConversation, {
  scope: ["workspaceId", chatScope],
  rowId: ["workspaceId", "externalId"],
  cells: {
    name: OptionalText,
    topic: OptionalText,
    purpose: OptionalText,
    properties: ConversationProperties,
  },
});

export const ChatMembers = sealedTable(chatMember, {
  scope: ["workspaceId", chatScope],
  rowId: ["workspaceId", "externalId"],
  cells: {
    name: Schema.String,
    displayName: OptionalText,
    title: OptionalText,
    email: OptionalText,
    avatarUrl: OptionalText,
    avatarImages: Schema.NullOr(Schema.Array(AvatarImage)),
    pronouns: OptionalText,
    fields: Schema.Array(ProfileField),
    status: Schema.NullOr(MemberStatus),
  },
});

export const ChatUsergroups = sealedTable(chatUsergroup, {
  scope: ["workspaceId", chatScope],
  rowId: ["workspaceId", "externalId"],
  cells: {
    handle: Schema.String,
    name: Schema.String,
    description: OptionalText,
  },
});

export const ChatFiles = sealedTable(chatFile, {
  scope: ["workspaceId", chatScope],
  rowId: ["workspaceId", "externalId"],
  cells: {
    name: Schema.String,
    title: OptionalText,
    urlPrivate: OptionalText,
    thumbUrl: OptionalText,
    preview: OptionalText,
    canvasHtml: OptionalText,
  },
  search: {
    from: ["name", "title"],
    text: (cells) => [cells.name, cells.title ?? ""],
  },
});

const placeCells = {
  name: Schema.String,
  domain: OptionalText,
  iconUrl: OptionalText,
};

export const ChatOrgs = sealedTable(chatOrg, {
  scope: ["workspaceId", chatScope],
  rowId: ["workspaceId", "externalId"],
  cells: placeCells,
});

export const ChatWorkspaces = sealedTable(chatWorkspace, {
  scope: ["id", chatScope],
  rowId: ["id"],
  cells: placeCells,
});

export const ChatSidebarSections = sealedTable(chatSidebarSection, {
  scope: ["workspaceId", chatScope],
  rowId: ["id"],
  cells: { name: OptionalText, emoji: OptionalText },
});

export const ChatSidebarImports = sealedTable(chatSidebarImport, {
  scope: ["workspaceId", chatScope],
  rowId: ["accountId"],
  cells: { snapshot: SlackSidebarSnapshot },
});

export const Drafts = sealedTable(chatDraft, {
  scope: ["workspaceId", chatScope],
  rowId: ["accountId", "conversationId", "threadRootId"],
  cells: {
    content: RichText,
    files: Schema.NullOr(Schema.Array(UploadedFile)),
  },
});

export const Preferences = sealedTable(memberSettings, {
  scope: ["organizationId", orgScope],
  rowId: ["organizationId", "userId"],
  cells: { chatPreferences: Schema.Unknown },
});

export const ScheduledMetadata = sealedTable(chatScheduledMetadata, {
  scope: ["workspaceId", chatScope],
  rowId: ["accountId", "scheduledId"],
  cells: { request: ScheduleMessageRequest },
});

export const TaskViews = sealedTable(chatTaskView, {
  scope: ["organizationId", orgScope],
  rowId: ["userId", "sourceKey"],
  cells: { view: Schema.Unknown },
});

export const TodoFieldRows = sealedTable(todoField, {
  scope: ["organizationId", orgScope],
  rowId: ["id"],
  cells: {
    definition: Schema.Struct({ name: Schema.String, type: FieldType }),
  },
});

export const TodoFieldValueRows = sealedTable(todoFieldValue, {
  scope: ["organizationId", orgScope],
  rowId: ["fieldId", "workItemId"],
  cells: { value: FieldValueInput },
});

export const AgentClaimRows = sealedTable(workItemAgentClaim, {
  scope: ["organizationId", orgScope],
  rowId: ["id"],
  cells: { instructions: Schema.String },
});

export const TodoActivityRows = sealedTable(todoActivity, {
  scope: ["organizationId", orgScope],
  rowId: ["id"],
  cells: { change: FieldChange },
});

export const OperationRecord = Schema.Struct({
  action: Schema.String,
  fingerprint: Schema.String,
  outcome: OperationOutcome,
});
export const Operations = sealedTable(chatOperation, {
  scope: ["workspaceId", chatScope],
  rowId: ["accountId", "operationId"],
  cells: { record: OperationRecord },
});

export const TaskRows = sealedTable(chatTaskRow, {
  scope: ["workspaceId", chatScope],
  rowId: ["fileId", "itemId"],
  cells: { title: Schema.String },
});
