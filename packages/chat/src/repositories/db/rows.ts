import type { Opened } from "@avazal/crypto/sealing/sealed-tables";
import {
  type chatConversation,
  chatFile,
  chatMember,
  chatMessage,
  type chatWorkspace,
} from "@avazal/db/schema";
import {
  Conversation,
  Member,
  StoredHistoryDays,
  Workspace,
} from "@avazal/schema/chat/chat";
import type { ChatProviderId } from "@avazal/schema/chat/ids";
import { ChatFile, MessageFields } from "@avazal/schema/chat/messages/message";
import { getTableColumns } from "drizzle-orm";
import { Schema } from "effect";
import { CAPABILITIES } from "../../domain/capabilities";
import type {
  ChatConversations,
  ChatFiles,
  ChatMembers,
  ChatMessages,
  ChatWorkspaces,
} from "../sealing/sealed-tables";

export type ConversationRow = typeof chatConversation.$inferSelect;
const { searchTerms: _searchTerms, ...messageColumns } =
  getTableColumns(chatMessage);

export { messageColumns };
export const memberColumns = {
  workspaceId: chatMember.workspaceId,
  externalId: chatMember.externalId,
  orgExternalId: chatMember.orgExternalId,
  kind: chatMember.kind,
  name: chatMember.name,
  displayName: chatMember.displayName,
  title: chatMember.title,
  email: chatMember.email,
  avatarUrl: chatMember.avatarUrl,
  avatarImages: chatMember.avatarImages,
  pronouns: chatMember.pronouns,
  fields: chatMember.fields,
  timeZone: chatMember.timeZone,
  status: chatMember.status,
  isDeleted: chatMember.isDeleted,
  isGuest: chatMember.isGuest,
  isAdmin: chatMember.isAdmin,
};
type MemberRow = Pick<
  typeof chatMember.$inferSelect,
  keyof typeof memberColumns
>;
export type MessageRow = Omit<typeof chatMessage.$inferSelect, "searchTerms">;
type FileRow = typeof chatFile.$inferSelect;
export type WorkspaceRow = typeof chatWorkspace.$inferSelect;

export type OpenedConversation = Opened<
  typeof ChatConversations.cells,
  ConversationRow
>;
type OpenedMember = Opened<typeof ChatMembers.cells, MemberRow>;
export type OpenedMessage = Opened<typeof ChatMessages.cells, MessageRow>;
export const fileColumns = {
  workspaceId: chatFile.workspaceId,
  externalId: chatFile.externalId,
  name: chatFile.name,
  title: chatFile.title,
  mimeType: chatFile.mimeType,
  fileType: chatFile.fileType,
  mode: chatFile.mode,
  size: chatFile.size,
  width: chatFile.width,
  height: chatFile.height,
  preview: chatFile.preview,
  durationMs: chatFile.durationMs,
  access: chatFile.access,
  deletedAt: chatFile.deletedAt,
};
type OpenedFile = Opened<
  typeof ChatFiles.cells,
  Pick<FileRow, keyof typeof fileColumns>
>;
type OpenedWorkspace = Opened<typeof ChatWorkspaces.cells, WorkspaceRow>;

const validateWorkspace = Schema.validateSync(Workspace);
const decodeHistoryDays = Schema.decodeUnknownSync(StoredHistoryDays);
const validateConversation = Schema.validateSync(Conversation);
const validateUnsealedMember = Schema.validateSync(
  Member.omit(
    "name",
    "displayName",
    "title",
    "email",
    "avatarUrl",
    "avatarImages",
    "pronouns",
    "fields",
    "status"
  )
);
const validateUnsealedFields = Schema.validateSync(
  MessageFields.omit("system", "content", "attachments")
);
const validateFile = Schema.validateSync(ChatFile);

export const capabilitiesOf = (row: { readonly provider: ChatProviderId }) =>
  CAPABILITIES[row.provider];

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

export const memberFromRow = (row: OpenedMember): Member => ({
  ...validateUnsealedMember({
    workspaceId: row.workspaceId,
    externalId: row.externalId,
    orgExternalId: row.orgExternalId,
    kind: row.kind,
    timeZone: row.timeZone,
    deleted: row.isDeleted,
    guest: row.isGuest,
    admin: row.isAdmin,
  }),
  name: row.name,
  displayName: row.displayName,
  title: row.title,
  email: row.email,
  avatarUrl: row.avatarUrl,
  avatarImages: row.avatarImages ?? [],
  pronouns: row.pronouns,
  fields: row.fields,
  status: row.status,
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
    preview: row.preview,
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

export const messageFieldsFromRow = (row: OpenedMessage): MessageFields => ({
  ...validateUnsealedFields({
    id: row.externalId,
    sentAt: row.sentAt,
    author: authorOf(row),
    kind: row.kind,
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
  }),
  system: row.system,
  content: row.content,
  attachments: row.attachments,
});
