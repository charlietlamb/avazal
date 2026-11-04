import type { Opened } from "@avazal/crypto/sealed-tables";
import type {
  chatConversation,
  chatFile,
  chatMember,
  chatMessage,
  chatWorkspace,
} from "@avazal/db/schema";
import {
  Conversation,
  Member,
  StoredHistoryDays,
  Workspace,
} from "@avazal/schema/chat";
import { ChatProviderId } from "@avazal/schema/chat-ids";
import { ChatFile, MessageFields } from "@avazal/schema/chat-message";
import { Schema } from "effect";
import { CAPABILITIES } from "../domain/capabilities";
import type {
  ChatConversations,
  ChatFiles,
  ChatMembers,
  ChatMessages,
  ChatWorkspaces,
} from "./sealed-tables";

export type ConversationRow = typeof chatConversation.$inferSelect;
type MemberRow = typeof chatMember.$inferSelect;
export type MessageRow = Omit<typeof chatMessage.$inferSelect, "searchTerms">;
type FileRow = typeof chatFile.$inferSelect;
export type WorkspaceRow = typeof chatWorkspace.$inferSelect;

type OpenedConversation = Opened<
  typeof ChatConversations.cells,
  ConversationRow
>;
type OpenedMember = Opened<typeof ChatMembers.cells, MemberRow>;
export type OpenedMessage = Opened<typeof ChatMessages.cells, MessageRow>;
type OpenedFile = Opened<typeof ChatFiles.cells, FileRow>;
type OpenedWorkspace = Opened<typeof ChatWorkspaces.cells, WorkspaceRow>;

const decodeProvider = Schema.decodeUnknownSync(ChatProviderId);
const validateWorkspace = Schema.validateSync(Workspace);
const decodeHistoryDays = Schema.decodeUnknownSync(StoredHistoryDays);
const validateConversation = Schema.validateSync(Conversation);
const validateMember = Schema.validateSync(Member);
const validateFields = Schema.validateSync(MessageFields);
const validateFile = Schema.validateSync(ChatFile);

export const capabilitiesOf = (row: { readonly provider: string }) =>
  CAPABILITIES[decodeProvider(row.provider)];

export const workspaceFromRow = (row: OpenedWorkspace): Workspace =>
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
    capabilities: capabilitiesOf(row),
    ownAppId: row.ownAppId,
    historyDays: decodeHistoryDays(row.historyDays),
  });

export const conversationFromRow = (row: OpenedConversation): Conversation =>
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
    ...row.properties,
    latestMessageAt: row.latestMessageAt,
  });

export const memberFromRow = (row: OpenedMember): Member =>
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
    avatarImages: row.avatarImages ?? [],
    pronouns: row.pronouns,
    fields: row.fields,
    timeZone: row.timeZone,
    status: row.status,
    deleted: row.isDeleted,
    guest: row.isGuest,
    admin: row.isAdmin,
  });

export const fileFromRow = (row: OpenedFile): ChatFile =>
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
    durationMs: row.durationMs,
    access: row.access,
    deletedAt: row.deletedAt,
  });

const authorOf = (row: OpenedMessage) => {
  if (row.appProfile !== null) {
    return { _tag: "App" as const, ...row.appProfile };
  }
  if (row.authorExternalId === null) {
    return { _tag: "Unknown" as const };
  }
  return { _tag: "Member" as const, memberId: row.authorExternalId };
};

export const messageFieldsFromRow = (row: OpenedMessage): MessageFields =>
  validateFields({
    id: row.externalId,
    sentAt: row.sentAt,
    author: authorOf(row),
    kind: row.kind,
    system: row.system,
    content: row.content,
    attachments: row.attachments,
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
