import {
  chatConversation,
  chatFile,
  chatMembership,
  chatMessage,
  chatMessageFile,
  chatReaction,
} from "@avazal/db/schema";
import type { Conversation, Member } from "@avazal/schema/chat";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import type { FileHit, SearchCounts } from "@avazal/schema/chat-search-api";
import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lt,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { Schema } from "effect";
import type { SearchPlan } from "../domain/search-plan";
import { searchMembers } from "./directory";
import { titleGroups } from "./group-titles";
import { conversationFromRow, fileFromRow, type MessageRow } from "./rows";
import type { Db } from "./tx";
import type { Viewer } from "./viewer";

const SIDE_LIMIT = 20;
const toConversationId = Schema.decodeUnknownSync(ConversationId);
const toExternalId = Schema.decodeUnknownSync(ExternalId);
const toWorkspaceId = Schema.decodeUnknownSync(ChatWorkspaceId);
const DIRECT_KINDS = ["dm", "group", "self"];
const CHANNEL_KINDS = ["channel", "private"];
const LINK = /https?:\/\//;

const likeAny = (text: string) =>
  `%${text.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;

const tsQuery = (text: string) => sql`websearch_to_tsquery('simple', ${text})`;

const visibleTo = (viewer: Viewer) =>
  and(
    eq(chatMembership.accountId, viewer.accountId),
    isNull(chatMembership.leftAt)
  );

const hasFilter = (plan: SearchPlan, db: Db): SQL | undefined => {
  switch (plan.has) {
    case "link":
      return sql`${chatMessage.plainText} ~ ${LINK.source}`;
    case "pin":
      return eq(chatMessage.isPinned, true);
    case "file":
      return exists(
        db
          .select({ one: sql`1` })
          .from(chatMessageFile)
          .where(
            and(
              eq(chatMessageFile.conversationId, chatMessage.conversationId),
              eq(chatMessageFile.messageId, chatMessage.externalId)
            )
          )
      );
    case "reaction":
      return exists(
        db
          .select({ one: sql`1` })
          .from(chatReaction)
          .where(
            and(
              eq(chatReaction.conversationId, chatMessage.conversationId),
              eq(chatReaction.messageId, chatMessage.externalId)
            )
          )
      );
    default:
      return;
  }
};

const messageFilters = (db: Db, viewer: Viewer, plan: SearchPlan) =>
  and(
    visibleTo(viewer),
    isNull(chatMessage.deletedAt),
    plan.text === ""
      ? undefined
      : sql`${chatMessage.search} @@ ${tsQuery(plan.text)}`,
    plan.conversationId === null
      ? undefined
      : eq(chatMessage.conversationId, plan.conversationId),
    plan.fromMemberId === null
      ? undefined
      : eq(chatMessage.authorExternalId, plan.fromMemberId),
    plan.after === null ? undefined : gte(chatMessage.sentAt, plan.after),
    plan.before === null ? undefined : lt(chatMessage.sentAt, plan.before),
    plan.threadsOnly ? isNotNull(chatMessage.threadRootId) : undefined,
    hasFilter(plan, db)
  );

const isDirect = inArray(chatConversation.kind, DIRECT_KINDS);

export const searchMessageRows = async (
  db: Db,
  viewer: Viewer,
  plan: SearchPlan
): Promise<readonly MessageRow[]> => {
  const rank =
    plan.text === ""
      ? sql`0`
      : sql`ts_rank(${chatMessage.search}, ${tsQuery(plan.text)})`;
  const order =
    plan.sort === "newest"
      ? [desc(chatMessage.sentAt), desc(chatMessage.externalId)]
      : [desc(rank), desc(chatMessage.sentAt)];
  const rows = await db
    .select({ message: chatMessage })
    .from(chatMessage)
    .innerJoin(
      chatMembership,
      eq(chatMembership.conversationId, chatMessage.conversationId)
    )
    .innerJoin(
      chatConversation,
      eq(chatConversation.id, chatMessage.conversationId)
    )
    .where(
      and(
        messageFilters(db, viewer, plan),
        plan.scope === "direct" ? isDirect : undefined
      )
    )
    .orderBy(...order)
    .limit(plan.limit);
  return rows.map((row) => row.message);
};

export const messageCounts = async (
  db: Db,
  viewer: Viewer,
  plan: SearchPlan
) => {
  const rows = await db
    .select({ direct: sql<boolean>`${isDirect}`, total: count() })
    .from(chatMessage)
    .innerJoin(
      chatMembership,
      eq(chatMembership.conversationId, chatMessage.conversationId)
    )
    .innerJoin(
      chatConversation,
      eq(chatConversation.id, chatMessage.conversationId)
    )
    .where(messageFilters(db, viewer, plan))
    .groupBy(sql`1`);
  const direct = rows.find((row) => row.direct)?.total ?? 0;
  const other = rows.find((row) => !row.direct)?.total ?? 0;
  return { messages: direct + other, dms: direct };
};

export const searchFiles = async (
  db: Db,
  viewer: Viewer,
  text: string
): Promise<readonly FileHit[]> => {
  if (text === "") {
    return [];
  }
  const pattern = likeAny(text);
  const rows = await db
    .selectDistinctOn([chatFile.externalId], {
      file: chatFile,
      conversationId: chatMessageFile.conversationId,
      sharedBy: chatMessage.authorExternalId,
      sharedAt: chatMessage.sentAt,
    })
    .from(chatFile)
    .innerJoin(
      chatMessageFile,
      and(
        eq(chatMessageFile.workspaceId, chatFile.workspaceId),
        eq(chatMessageFile.fileExternalId, chatFile.externalId)
      )
    )
    .innerJoin(
      chatMessage,
      and(
        eq(chatMessage.conversationId, chatMessageFile.conversationId),
        eq(chatMessage.externalId, chatMessageFile.messageId)
      )
    )
    .innerJoin(
      chatMembership,
      eq(chatMembership.conversationId, chatMessageFile.conversationId)
    )
    .where(
      and(
        eq(chatFile.workspaceId, viewer.workspace.id),
        isNull(chatFile.deletedAt),
        visibleTo(viewer),
        or(ilike(chatFile.name, pattern), ilike(chatFile.title, pattern))
      )
    )
    .orderBy(asc(chatFile.externalId), desc(chatMessage.sentAt))
    .limit(SIDE_LIMIT);
  return rows
    .map(
      (row): FileHit => ({
        file: fileFromRow(row.file),
        conversationId: toConversationId(row.conversationId),
        sharedBy: row.sharedBy === null ? null : toExternalId(row.sharedBy),
        sharedAt: row.sharedAt,
      })
    )
    .toSorted(
      (left, right) =>
        (right.sharedAt?.getTime() ?? 0) - (left.sharedAt?.getTime() ?? 0)
    );
};

export const searchChannels = async (
  db: Db,
  viewer: Viewer,
  text: string
): Promise<readonly Conversation[]> => {
  if (text === "") {
    return [];
  }
  const pattern = likeAny(text);
  const rows = await db
    .select({ conversation: chatConversation })
    .from(chatMembership)
    .innerJoin(
      chatConversation,
      eq(chatConversation.id, chatMembership.conversationId)
    )
    .where(
      and(
        visibleTo(viewer),
        inArray(chatConversation.kind, CHANNEL_KINDS),
        or(
          ilike(chatConversation.name, pattern),
          ilike(chatConversation.topic, pattern),
          ilike(chatConversation.purpose, pattern)
        )
      )
    )
    .orderBy(asc(chatConversation.name))
    .limit(SIDE_LIMIT);
  return titleGroups(
    db,
    viewer.memberId,
    rows.map((row) => conversationFromRow(row.conversation))
  );
};

export const searchPeople = (
  db: Db,
  viewer: Viewer,
  text: string
): Promise<readonly Member[]> =>
  text === ""
    ? Promise.resolve([])
    : searchMembers(db, toWorkspaceId(viewer.workspace.id), text, SIDE_LIMIT);

export const emptyCounts: SearchCounts = {
  messages: 0,
  dms: 0,
  files: 0,
  people: 0,
  channels: 0,
  canvases: 0,
};
