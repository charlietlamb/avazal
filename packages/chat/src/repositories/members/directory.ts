import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import {
  chatConversationMember,
  chatFile,
  chatMember,
  chatMembership,
  chatMessageFile,
} from "@avazal/db/schema";
import type { Member } from "@avazal/schema/chat/chat";
import type { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import {
  type AnyColumn,
  and,
  count,
  eq,
  inArray,
  isNull,
  notExists,
  sql,
} from "drizzle-orm";
import { Effect } from "effect";
import { fileFromRow, memberColumns, memberFromRow } from "../db/rows";
import type { Db } from "../db/tx";
import type { Viewer } from "../db/viewer";
import { loadMembers } from "../hydrate/hydrate";
import { ChatFiles, ChatMembers } from "../sealing/sealed-tables";
import type { MemberName } from "./member-names";
import { heldBy } from "./membership";

const MEMBER_SEARCH_LIMIT = 20;

export const NOT_PEOPLE = ["bot", "app", "system"] as const;

const isNonPersonMember = (db: Db) =>
  db
    .select({ id: chatMember.externalId })
    .from(chatMember)
    .where(
      and(
        eq(chatMember.workspaceId, chatConversationMember.workspaceId),
        eq(chatMember.externalId, chatConversationMember.memberExternalId),
        inArray(chatMember.kind, [...NOT_PEOPLE])
      )
    );

const humanMembersOf = (db: Db, conversation: string | AnyColumn) =>
  and(
    eq(chatConversationMember.conversationId, conversation),
    notExists(isNonPersonMember(db))
  );

export const humanMemberCount = (db: Db, conversation: AnyColumn) =>
  sql<number>`(${db
    .select({ total: count() })
    .from(chatConversationMember)
    .where(humanMembersOf(db, conversation))})`.mapWith(Number);

export const memberCount = async (db: Db, conversationId: string) => {
  const [row] = await db
    .select({ total: count() })
    .from(chatConversationMember)
    .where(humanMembersOf(db, conversationId));
  return row?.total ?? 0;
};

export const findMember = (
  db: Db,
  sealed: typeof SealedTables.Service,
  workspaceId: ChatWorkspaceId,
  memberId: ExternalId
) =>
  Effect.gen(function* () {
    const rows = yield* Effect.promise(() =>
      db
        .select(memberColumns)
        .from(chatMember)
        .where(
          and(
            eq(chatMember.workspaceId, workspaceId),
            eq(chatMember.externalId, memberId)
          )
        )
    );
    const [row] = yield* sealed.open(ChatMembers, rows);
    return row === undefined ? undefined : memberFromRow(row);
  });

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

export const searchMembers = (
  db: Db,
  sealed: typeof SealedTables.Service,
  workspaceId: ChatWorkspaceId,
  names: readonly MemberName[],
  query: string,
  limit = MEMBER_SEARCH_LIMIT
) =>
  Effect.gen(function* () {
    const wanted = query.trim().toLowerCase();
    const matched = names
      .filter((row) => matchesMember(wanted, row.name, row.displayName))
      .toSorted(
        (left, right) =>
          left.name.localeCompare(right.name) ||
          left.externalId.localeCompare(right.externalId)
      )
      .slice(0, limit)
      .map((row) => row.externalId);
    const members = yield* loadMembers(db, sealed, workspaceId, matched);
    const byId = new Map<string, Member>(
      members.map((member) => [member.externalId, member])
    );
    return matched.flatMap((id) => {
      const member = byId.get(id);
      return member === undefined ? [] : [member];
    });
  });

export const visibleFile = (
  db: Db,
  sealed: typeof SealedTables.Service,
  viewer: Viewer,
  fileId: ExternalId
) =>
  Effect.gen(function* () {
    const rows = yield* Effect.promise(() =>
      db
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
            heldBy(viewer.accountId)
          )
        )
        .where(
          and(
            eq(chatFile.workspaceId, viewer.workspace.id),
            eq(chatFile.externalId, fileId),
            isNull(chatFile.deletedAt)
          )
        )
        .limit(1)
    );
    const [file] = yield* sealed.open(
      ChatFiles,
      rows.map((row) => row.file)
    );
    return file === undefined
      ? undefined
      : {
          file: fileFromRow(file),
          source: { url: file.urlPrivate, thumbUrl: file.thumbUrl },
        };
  });
