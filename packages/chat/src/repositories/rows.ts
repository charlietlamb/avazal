import type { ScopeKeys } from "@avazal/crypto/scope-keys";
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
  MemberStatus,
  Workspace,
} from "@avazal/schema/chat";
import { ChatProviderId } from "@avazal/schema/chat-ids";
import {
  type AppAuthor,
  ChatFile,
  MessageFields,
} from "@avazal/schema/chat-message";
import { Schema } from "effect";
import { CAPABILITIES } from "../domain/capabilities";
import {
  conversationCells,
  fileCells,
  memberCells,
  messageCells,
  messageRowId,
  workspaceCells,
  workspaceRowId,
} from "./sealed-rows";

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
const decodeStatus = Schema.decodeSync(MemberStatus);

export const capabilitiesOf = (row: WorkspaceRow) =>
  CAPABILITIES[decodeProvider(row.provider)];

export const workspaceFromRow = (
  keys: ScopeKeys,
  row: WorkspaceRow
): Workspace =>
  validateWorkspace({
    id: row.id,
    provider: row.provider,
    externalId: row.externalId,
    ...workspaceCells.open(keys, row.id, row),
    plan: row.plan,
    status: row.status,
    statusReason: row.statusReason,
    capabilities: capabilitiesOf(row),
    ownAppId: row.ownAppId,
  });

export const conversationFromRow = (
  keys: ScopeKeys,
  row: ConversationRow
): Conversation => {
  const { properties, ...text } = conversationCells.open(
    keys,
    workspaceRowId(row),
    row
  );
  return validateConversation({
    id: row.id,
    workspaceId: row.workspaceId,
    externalId: row.externalId,
    kind: row.kind,
    ...text,
    dmMemberId: row.dmMemberExternalId,
    shared: row.shared,
    archived: row.isArchived,
    readOnly: row.isReadOnly,
    ...properties,
    latestMessageAt: row.latestMessageAt,
  });
};

export const memberFromRow = (keys: ScopeKeys, row: MemberRow): Member =>
  validateMember({
    workspaceId: row.workspaceId,
    externalId: row.externalId,
    orgExternalId: row.orgExternalId,
    kind: row.kind,
    ...memberCells.open(keys, workspaceRowId(row), row),
    timeZone: row.timeZone,
    status: row.status === null ? null : decodeStatus(row.status),
    deleted: row.isDeleted,
    guest: row.isGuest,
    admin: row.isAdmin,
  });

export const fileFromRow = (keys: ScopeKeys, row: FileRow): ChatFile => {
  const cells = fileCells.open(keys, workspaceRowId(row), row);
  return validateFile({
    id: row.externalId,
    name: cells.name,
    title: cells.title,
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
};

const authorOf = (row: MessageRow, appProfile: AppAuthor | null) => {
  if (appProfile !== null) {
    return { _tag: "App" as const, ...appProfile };
  }
  if (row.authorExternalId === null) {
    return { _tag: "Unknown" as const };
  }
  return { _tag: "Member" as const, memberId: row.authorExternalId };
};

export const messageFieldsFromRow = (
  keys: ScopeKeys,
  row: MessageRow
): MessageFields => {
  const cells = messageCells.open(keys, messageRowId(row), row);
  return validateFields({
    id: row.externalId,
    sentAt: row.sentAt,
    author: authorOf(row, cells.appProfile),
    kind: row.kind,
    system: cells.system,
    content: cells.content,
    attachments: cells.attachments,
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
};
