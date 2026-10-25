import type {
  chatConversation,
  chatFile,
  chatMember,
  chatMessage,
  chatWorkspace,
} from "@avazal/db/schema";
import {
  Conversation,
  ConversationProperties,
  Member,
  MemberStatus,
  Workspace,
} from "@avazal/schema/chat";
import { ChatProviderId } from "@avazal/schema/chat-ids";
import {
  AppAuthor,
  Attachment,
  ChatFile,
  MessageFields,
  SystemEvent,
} from "@avazal/schema/chat-message";
import { RichText } from "@avazal/schema/chat-rich-text";
import { Schema } from "effect";
import { CAPABILITIES } from "../domain/capabilities";

export type ConversationRow = typeof chatConversation.$inferSelect;
export type MemberRow = typeof chatMember.$inferSelect;
export type MessageRow = typeof chatMessage.$inferSelect;
export type FileRow = typeof chatFile.$inferSelect;
export type WorkspaceRow = typeof chatWorkspace.$inferSelect;

const decodeProvider = Schema.decodeUnknownSync(ChatProviderId);
const validateWorkspace = Schema.validateSync(Workspace);
const validateConversation = Schema.validateSync(Conversation);
const validateMember = Schema.validateSync(Member);
const validateFields = Schema.validateSync(MessageFields);
const validateFile = Schema.validateSync(ChatFile);
const decodeProperties = Schema.decodeSync(ConversationProperties);
const decodeStatus = Schema.decodeSync(MemberStatus);
const decodeContent = Schema.decodeSync(RichText);
const decodeAttachments = Schema.decodeSync(Schema.Array(Attachment));
const decodeSystem = Schema.decodeSync(SystemEvent);
const decodeApp = Schema.decodeSync(AppAuthor);

export const workspaceFromRow = (row: WorkspaceRow): Workspace =>
  validateWorkspace({
    id: row.id,
    provider: row.provider,
    externalId: row.externalId,
    name: row.name,
    domain: row.domain,
    iconUrl: row.iconUrl,
    plan: row.plan,
    status: row.status,
    statusReason: row.statusReason,
    capabilities: CAPABILITIES[decodeProvider(row.provider)],
    ownAppId: row.ownAppId,
  });

export const conversationFromRow = (row: ConversationRow): Conversation =>
  validateConversation({
    id: row.id,
    workspaceId: row.workspaceId,
    externalId: row.externalId,
    kind: row.kind,
    name: row.name,
    topic: row.topic,
    purpose: row.purpose,
    dmMemberId: row.dmMemberExternalId,
    shared: row.shared,
    archived: row.isArchived,
    readOnly: row.isReadOnly,
    ...decodeProperties(row.properties),
    latestMessageAt: row.latestMessageAt,
  });

export const memberFromRow = (row: MemberRow): Member =>
  validateMember({
    workspaceId: row.workspaceId,
    externalId: row.externalId,
    orgExternalId: row.orgExternalId,
    kind: row.kind,
    name: row.name,
    displayName: row.displayName,
    title: row.title,
    email: row.email,
    avatarUrl: row.avatarUrl,
    timeZone: row.timeZone,
    pronouns: row.pronouns,
    fields: row.fields,
    status: row.status === null ? null : decodeStatus(row.status),
    deleted: row.isDeleted,
    guest: row.isGuest,
    admin: row.isAdmin,
  });

export const fileFromRow = (row: FileRow): ChatFile =>
  validateFile({
    id: row.externalId,
    name: row.name,
    title: row.title,
    mimeType: row.mimeType,
    fileType: row.fileType,
    mode: row.mode,
    size: row.size,
    imageSize:
      row.width === null || row.height === null
        ? null
        : { width: row.width, height: row.height },
    access: row.access,
    deletedAt: row.deletedAt,
  });

const authorOf = (row: MessageRow) => {
  if (row.appProfile !== null) {
    return { _tag: "App" as const, ...decodeApp(row.appProfile) };
  }
  if (row.authorExternalId === null) {
    return { _tag: "Unknown" as const };
  }
  return { _tag: "Member" as const, memberId: row.authorExternalId };
};

export const messageFieldsFromRow = (row: MessageRow): MessageFields =>
  validateFields({
    id: row.externalId,
    sentAt: row.sentAt,
    author: authorOf(row),
    kind: row.kind,
    system: row.system === null ? null : decodeSystem(row.system),
    content: decodeContent(row.content),
    attachments: decodeAttachments(row.attachments),
    thread:
      row.threadRootId === null
        ? null
        : {
            rootId: row.threadRootId,
            replyCount: row.replyCount,
            replyMemberIds: row.replyMemberIds,
            latestReplyAt: row.latestReplyAt,
            broadcast: row.isBroadcast,
            locked: row.isLocked,
          },
    editedAt: row.editedAt,
    restricted: row.restricted,
  });
