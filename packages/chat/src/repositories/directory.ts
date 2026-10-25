import type { ScopeKeys } from "@avazal/crypto/scope-keys";
import {
  chatConversationMember,
  chatFile,
  chatMember,
  chatMembership,
  chatMessageFile,
} from "@avazal/db/schema";
import type { Member } from "@avazal/schema/chat";
import type { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat-ids";
import { and, count, eq, isNull } from "drizzle-orm";
import { loadMembers } from "./hydrate";
import { fileFromRow, memberFromRow } from "./rows";
import { memberCells, workspaceRowId } from "./sealed-rows";
import type { Db } from "./tx";
import type { Viewer } from "./viewer";

const MEMBER_SEARCH_LIMIT = 20;

export const memberCount = async (db: Db, conversationId: string) => {
  const [row] = await db
    .select({ total: count() })
    .from(chatConversationMember)
    .where(eq(chatConversationMember.conversationId, conversationId));
  return row?.total ?? 0;
};

export const findMember = async (
  db: Db,
  keys: ScopeKeys,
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
  return row === undefined ? undefined : memberFromRow(keys, row);
};

const matchesMember = (
  query: string,
  name: string,
  displayName: string | null
) => {
  const lowered = name.toLowerCase();
  return (
    lowered.startsWith(query) ||
    lowered.includes(` ${query}`) ||
    (displayName?.toLowerCase().startsWith(query) ?? false)
  );
};

export const searchMembers = async (
  db: Db,
  keys: ScopeKeys,
  workspaceId: ChatWorkspaceId,
  query: string,
  limit = MEMBER_SEARCH_LIMIT
) => {
  const wanted = query.trim().toLowerCase();
  const names = await db
    .select({
      workspaceId: chatMember.workspaceId,
      externalId: chatMember.externalId,
      name: chatMember.name,
      displayName: chatMember.displayName,
    })
    .from(chatMember)
    .where(
      and(
        eq(chatMember.workspaceId, workspaceId),
        eq(chatMember.isDeleted, false)
      )
    );
  const matched = names
    .map((row) => ({
      externalId: row.externalId,
      ...memberCells.openSome(keys, workspaceRowId(row), {
        name: row.name,
        displayName: row.displayName,
      }),
    }))
    .filter((row) => matchesMember(wanted, row.name, row.displayName))
    .toSorted(
      (left, right) =>
        left.name.localeCompare(right.name) ||
        left.externalId.localeCompare(right.externalId)
    )
    .slice(0, limit)
    .map((row) => row.externalId);
  const members = await loadMembers(db, keys, workspaceId, matched);
  const byId = new Map<string, Member>(
    members.map((member) => [member.externalId, member])
  );
  return matched.flatMap((id) => {
    const member = byId.get(id);
    return member === undefined ? [] : [member];
  });
};

export const visibleFile = async (
  db: Db,
  keys: ScopeKeys,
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
  return row === undefined ? undefined : fileFromRow(keys, row.file);
};
