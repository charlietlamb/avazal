import {
  chatMembership,
  chatMention,
  chatMessage,
  chatThreadState,
} from "@avazal/db/schema";
import type { SidebarThreads } from "@avazal/schema/chat/api/read";
import { and, eq, inArray, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Db } from "../db/tx";
import type { Viewer } from "../db/viewer";
import { heldBy, joinedMembership } from "../members/membership";

const reply = alias(chatMessage, "reply");
const read = alias(chatMessage, "read");
const mine = alias(chatMessage, "mine");
const source = (name: string) => sql`${chatMessage} ${sql.identifier(name)}`;

const inThread = (row: typeof reply | typeof mine) =>
  and(
    eq(row.conversationId, chatThreadState.conversationId),
    eq(row.threadRootId, chatThreadState.rootMessageId)
  );

const readPoint = (viewer: Viewer) => sql`coalesce(
  (select ${read.sentAt} from ${source("read")}
    where ${read.conversationId} = ${chatThreadState.conversationId}
      and ${read.externalId} = ${chatThreadState.lastReadMessageId}),
  (select max(${mine.sentAt}) from ${source("mine")}
    where ${inThread(mine)} and ${mine.authorExternalId} = ${viewer.memberId}),
  '-infinity'::timestamptz
)`;

const unreadReplies = (viewer: Viewer, extra = sql`true`) => sql<number>`(
  select count(*)::int from ${source("reply")}
  where ${inThread(reply)}
    and ${reply.externalId} <> ${chatThreadState.rootMessageId}
    and ${reply.deletedAt} is null
    and ${reply.authorExternalId} is distinct from ${viewer.memberId}
    and ${reply.sentAt} > ${readPoint(viewer)}
    and ${extra}
)`;

const mentioning = (targets: readonly string[]) => sql`exists (
  select 1 from ${chatMention}
  where ${chatMention.conversationId} = ${reply.conversationId}
    and ${chatMention.messageId} = ${reply.externalId}
    and ${inArray(chatMention.target, [...targets])}
)`;

/* Slack's badge counts unread thread mentions, plus followed threads with other unread replies. */
export const sidebarThreads = async (
  db: Db,
  viewer: Viewer,
  targets: readonly string[]
): Promise<SidebarThreads> => {
  const threads = db
    .select({
      unread: unreadReplies(viewer).as("unread"),
      mentions: unreadReplies(viewer, mentioning(targets)).as("mentions"),
    })
    .from(chatThreadState)
    .innerJoin(
      chatMembership,
      and(
        eq(chatMembership.conversationId, chatThreadState.conversationId),
        heldBy(chatThreadState.accountId),
        joinedMembership
      )
    )
    .where(
      and(
        eq(chatThreadState.accountId, viewer.accountId),
        eq(chatThreadState.following, true)
      )
    )
    .as("threads");
  const [row] = await db
    .select({
      mentions: sql<number>`coalesce(sum(${threads.mentions}), 0)::int`,
      unread: sql<number>`(count(*) filter (where ${threads.unread} > 0 and ${threads.mentions} = 0))::int`,
    })
    .from(threads);
  return { mentions: row?.mentions ?? 0, unread: row?.unread ?? 0 };
};
