import {
  chatAccount,
  chatMembership,
  chatMention,
  chatMessage,
  chatThreadState,
} from "@avazal/db/schema";
import {
  NO_SIDEBAR_THREADS,
  type SidebarThreads,
} from "@avazal/schema/chat/api/read";
import type { ConversationId } from "@avazal/schema/chat/ids";
import { and, eq, gt, inArray, isNull, ne, type SQL, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Db } from "../db/tx";
import type { Viewer } from "../db/viewer";
import { heldBy, joinedMembership } from "../members/membership";

const reply = alias(chatMessage, "reply");
const mine = alias(chatMessage, "mine");
const fresh = alias(chatMessage, "fresh");
const source = (name: string) => sql`${chatMessage} ${sql.identifier(name)}`;

const inThread = (row: typeof reply | typeof mine | typeof fresh) =>
  and(
    eq(row.conversationId, chatThreadState.conversationId),
    eq(row.threadRootId, chatThreadState.rootMessageId)
  );

export const threadAccount = eq(chatAccount.id, chatThreadState.accountId);

const connectedAt = sql`case when ${chatThreadState.source} = 'avazal'
  then ${chatAccount.createdAt} else '-infinity'::timestamptz end`;

const replyPosition = (row: typeof reply | typeof mine | typeof fresh) =>
  sql`(${row.sentAt}, ${row.externalId})`;

const afterRead = (row: typeof reply | typeof fresh) =>
  sql`${row.sentAt} > ${connectedAt}
    and ${replyPosition(row)} > (
      coalesce(${chatThreadState.lastReadAt}, '-infinity'::timestamptz),
      coalesce(${chatThreadState.lastReadMessageId}, '')
    )`;

const afterOwnReply = (viewer: Viewer) =>
  sql`(${chatThreadState.lastReadAt} is not null or not exists (
    select 1 from ${source("mine")}
    where ${inThread(mine)}
      and ${mine.authorExternalId} = ${viewer.memberId}
      and ${replyPosition(mine)} >= ${replyPosition(reply)}
  ))`;

export const repliedSinceRead = sql`exists (
  select 1 from ${source("fresh")}
  where ${inThread(fresh)}
    and ${afterRead(fresh)}
)`;

export const unreadCount = sql<number>`count(*)::int`;

export const unreadReplies = <Fields extends Record<string, SQL.Aliased>>(
  db: Db,
  viewer: Viewer,
  fields: Fields
) =>
  db
    .select(fields)
    .from(reply)
    .where(
      and(
        inThread(reply),
        ne(reply.externalId, chatThreadState.rootMessageId),
        isNull(reply.deletedAt),
        sql`${reply.authorExternalId} is distinct from ${viewer.memberId}`,
        afterRead(reply),
        afterOwnReply(viewer)
      )
    )
    .as("unread_replies");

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
  const unread = unreadReplies(db, viewer, {
    count: unreadCount.as("count"),
    mentions:
      sql<number>`(count(*) filter (where ${mentioning(targets)}))::int`.as(
        "mentions"
      ),
  });
  const [row] = await db
    .select({
      mentions: sql<number>`coalesce(sum(${unread.mentions}), 0)::int`,
      unread: sql<number>`(count(*) filter (where ${unread.mentions} = 0))::int`,
      withReplies: sql<number>`count(*)::int`,
      conversations: sql<
        ConversationId[]
      >`coalesce(array_agg(distinct ${chatThreadState.conversationId}), '{}')`,
    })
    .from(chatThreadState)
    .innerJoin(chatAccount, threadAccount)
    .innerJoin(
      chatMembership,
      and(
        eq(chatMembership.conversationId, chatThreadState.conversationId),
        heldBy(chatThreadState.accountId),
        joinedMembership
      )
    )
    .crossJoinLateral(unread)
    .where(
      and(
        eq(chatThreadState.accountId, viewer.accountId),
        eq(chatThreadState.following, true),
        repliedSinceRead,
        gt(unread.count, 0)
      )
    );
  return row ?? NO_SIDEBAR_THREADS;
};
