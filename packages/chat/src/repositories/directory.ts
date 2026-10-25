import {
  chatConversationMember,
  chatFile,
  chatMember,
  chatMembership,
  chatMessageFile,
} from "@avazal/db/schema";
import type { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat-ids";
import { and, asc, count, eq, ilike, isNull, or } from "drizzle-orm";
import { fileFromRow, memberFromRow } from "./rows";
import type { Db } from "./tx";
import type { Viewer } from "./viewer";

const MEMBER_SEARCH_LIMIT = 20;

const likePrefix = (query: string) =>
  `${query.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;

export const memberCount = async (db: Db, conversationId: string) => {
  const [row] = await db
    .select({ total: count() })
    .from(chatConversationMember)
    .where(eq(chatConversationMember.conversationId, conversationId));
  return row?.total ?? 0;
};

export const findMember = async (
  db: Db,
  workspaceId: ChatWorkspaceId,
  memberId: ExternalId
) => {
  const [row] = await db
    .select()
    .from(chatMember)
    .where(
      and(
        eq(chatMember.workspaceId, workspaceId),
        eq(chatMember.externalId, memberId)
      )
    );
  return row === undefined ? undefined : memberFromRow(row);
};

export const searchMembers = async (
  db: Db,
  workspaceId: ChatWorkspaceId,
  query: string,
  limit = MEMBER_SEARCH_LIMIT
) => {
  const prefix = likePrefix(query.trim());
  const rows = await db
    .select()
    .from(chatMember)
    .where(
      and(
        eq(chatMember.workspaceId, workspaceId),
        eq(chatMember.isDeleted, false),
        or(
          ilike(chatMember.name, prefix),
          ilike(chatMember.name, `% ${prefix}`),
          ilike(chatMember.displayName, prefix)
        )
      )
    )
    .orderBy(asc(chatMember.name), asc(chatMember.externalId))
    .limit(limit);
  return rows.map(memberFromRow);
};

export const visibleFile = async (
  db: Db,
  viewer: Viewer,
  fileId: ExternalId
) => {
  const [row] = await db
    .select({ file: chatFile })
    .from(chatFile)
    .innerJoin(
      chatMessageFile,
      and(
        eq(chatMessageFile.workspaceId, chatFile.workspaceId),
        eq(chatMessageFile.fileExternalId, chatFile.externalId)
      )
    )
    .innerJoin(
      chatMembership,
      and(
        eq(chatMembership.conversationId, chatMessageFile.conversationId),
        eq(chatMembership.accountId, viewer.accountId),
        isNull(chatMembership.leftAt)
      )
    )
    .where(
      and(
        eq(chatFile.workspaceId, viewer.workspace.id),
        eq(chatFile.externalId, fileId),
        isNull(chatFile.deletedAt)
      )
    )
    .limit(1);
  return row === undefined ? undefined : fileFromRow(row.file);
};
