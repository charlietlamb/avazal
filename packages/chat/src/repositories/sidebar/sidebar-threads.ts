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
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { and, eq, gt, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Db } from "../db/tx";
import { personalTargets, type Viewer } from "../db/viewer";
import { heldBy, joinedMembership } from "../members/membership";
import { threadCandidates } from "./thread-candidates";

const reply = alias(chatMessage, "reply");
const mine = alias(chatMessage, "mine");
const fresh = alias(chatMessage, "fresh");
const source = (name: string) => sql`${chatMessage} ${sql.identifier(name)}`;

const inThread = (row: typeof reply | typeof mine | typeof fresh) =>
  and(
    eq(row.conversationId, chatMessage.conversationId),
    eq(row.threadRootId, chatMessage.externalId)
  );

const connectedAt = sql`case when ${chatThreadState.source} = 'provider'
  then '-infinity'::timestamptz else ${chatAccount.createdAt} end`;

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

const repliedSinceRead = sql`exists (
  select 1 from ${source("fresh")}
  where ${inThread(fresh)}
    and ${afterRead(fresh)}
)`;

const mentioning = (targets: readonly string[]) => sql`exists (
  select 1 from ${chatMention}
  where ${chatMention.conversationId} = ${reply.conversationId}
    and ${chatMention.messageId} = ${reply.externalId}
    and ${inArray(chatMention.target, [...targets])}
)`;

const unreadReplies = (db: Db, viewer: Viewer, targets: readonly string[]) =>
  db
    .select({
      count: sql<number>`count(*)::int`.as("count"),
      mentions:
        sql<number>`(count(*) filter (where ${mentioning(targets)}))::int`.as(
          "mentions"
        ),
    })
    .from(reply)
    .where(
      and(
        inThread(reply),
        ne(reply.externalId, chatMessage.externalId),
        isNull(reply.deletedAt),
        sql`${reply.authorExternalId} is distinct from ${viewer.memberId}`,
        afterRead(reply),
        afterOwnReply(viewer)
      )
    )
    .as("unread_replies");

export const unreadThreads = (
  db: Db,
  viewer: Viewer,
  followAll: readonly ExternalId[],
  targets: readonly string[] = []
) => {
  const candidates = threadCandidates(db, viewer, followAll);
  const unread = unreadReplies(db, viewer, targets);
  return db
    .select({
      conversationId: chatMessage.conversationId,
      rootId: chatMessage.externalId,
      count: unread.count,
      mentions: unread.mentions,
    })
    .from(candidates)
    .innerJoin(chatAccount, eq(chatAccount.id, viewer.accountId))
    .innerJoin(
      chatMembership,
      and(
        eq(chatMembership.conversationId, candidates.conversationId),
        heldBy(viewer.accountId),
        joinedMembership
      )
    )
    .innerJoin(
      chatMessage,
      and(
        eq(chatMessage.conversationId, candidates.conversationId),
        eq(chatMessage.externalId, candidates.rootId)
      )
    )
    .leftJoin(
      chatThreadState,
      and(
        eq(chatThreadState.accountId, viewer.accountId),
        eq(chatThreadState.conversationId, candidates.conversationId),
        eq(chatThreadState.rootMessageId, candidates.rootId)
      )
    )
    .crossJoinLateral(unread)
    .where(
      and(
        sql`(${chatThreadState.source} = 'provider' and not ${chatThreadState.following}) is not true`,
        repliedSinceRead,
        gt(unread.count, 0),
        gt(chatMessage.replyCount, 0),
        isNotNull(chatMessage.latestReplyAt)
      )
    )
    .as("unread_threads");
};

export const sidebarThreads = async (
  db: Db,
  viewer: Viewer,
  targets: readonly string[],
  followAll: readonly ExternalId[]
): Promise<SidebarThreads> => {
  const unread = unreadThreads(db, viewer, followAll, personalTargets(targets));
  const [row] = await db
    .select({
      mentions: sql<number>`coalesce(sum(${unread.mentions}), 0)::int`,
      unread: sql<number>`(count(*) filter (where ${unread.mentions} = 0))::int`,
      withReplies: sql<number>`count(*)::int`,
      conversations: sql<
        ConversationId[]
      >`coalesce(array_agg(distinct ${unread.conversationId}), '{}')`,
    })
    .from(unread);
  return row ?? NO_SIDEBAR_THREADS;
};
