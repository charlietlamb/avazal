import { chatMessage } from "@avazal/db/schema";
import type { ExternalId } from "@avazal/schema/chat/ids";
import {
  and,
  asc,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  lte,
  ne,
  or,
  sql,
} from "drizzle-orm";
import { messageKey } from "../../domain/messages/message-key";
import { keyed } from "../db/keyed";
import { type MessageRow, messageColumns } from "../db/rows";
import type { Db } from "../db/tx";
import type { ConversationViewer } from "../db/viewer";
import { showsInChannelSql } from "./message-visibility";

const PAGE = 50;

export interface StreamCursor {
  readonly after?: ExternalId;
  readonly around?: ExternalId;
  readonly before?: ExternalId;
  readonly limit?: number;
}

const inStream = and(
  showsInChannelSql,
  or(isNull(chatMessage.deletedAt), gt(chatMessage.replyCount, 0))
);

const anchorOf = async (db: Db, conversationId: string, messageId: string) => {
  const [anchor] = await db
    .select({ sentAt: chatMessage.sentAt, externalId: chatMessage.externalId })
    .from(chatMessage)
    .where(
      and(
        eq(chatMessage.conversationId, conversationId),
        eq(chatMessage.externalId, messageId)
      )
    );
  return anchor;
};

type Anchor = NonNullable<Awaited<ReturnType<typeof anchorOf>>>;

const pageFrom = async (
  db: Db,
  conversationId: string,
  direction: "older" | "newer",
  anchor: Anchor | undefined,
  inclusive: boolean,
  limit: number
) => {
  const comparison = direction === "older" ? sql`<` : sql`>`;
  const bound =
    anchor === undefined
      ? undefined
      : sql`(${chatMessage.sentAt}, ${chatMessage.externalId}) ${comparison}${inclusive ? sql`=` : sql``} (${anchor.sentAt}::timestamptz, ${anchor.externalId})`;
  const order =
    direction === "older"
      ? [desc(chatMessage.sentAt), desc(chatMessage.externalId)]
      : [asc(chatMessage.sentAt), asc(chatMessage.externalId)];
  const rows = await db
    .select(messageColumns)
    .from(chatMessage)
    .where(and(eq(chatMessage.conversationId, conversationId), inStream, bound))
    .orderBy(...order)
    .limit(limit + 1);
  const more = rows.length > limit;
  const page = rows.slice(0, limit);
  return {
    rows: direction === "older" ? page.reverse() : page,
    more,
  };
};

const NO_PAGE = { rows: [], hasOlder: false, hasNewer: false } as const;

export const streamPage = async (
  db: Db,
  viewer: ConversationViewer,
  cursor: StreamCursor
) => {
  const limit = cursor.limit ?? PAGE;
  const conversationId = viewer.conversation.id;
  const messageId = cursor.after ?? cursor.around ?? cursor.before;
  if (messageId === undefined) {
    const latest = await pageFrom(
      db,
      conversationId,
      "older",
      undefined,
      false,
      limit
    );
    return { rows: latest.rows, hasOlder: latest.more, hasNewer: false };
  }
  const anchor = await anchorOf(db, conversationId, messageId);
  if (anchor === undefined) {
    return NO_PAGE;
  }
  if (cursor.after !== undefined) {
    const newer = await pageFrom(
      db,
      conversationId,
      "newer",
      anchor,
      false,
      limit
    );
    return { rows: newer.rows, hasOlder: true, hasNewer: newer.more };
  }
  if (cursor.around !== undefined) {
    const half = Math.floor(limit / 2);
    const older = await pageFrom(
      db,
      conversationId,
      "older",
      anchor,
      true,
      half
    );
    const newer = await pageFrom(
      db,
      conversationId,
      "newer",
      anchor,
      false,
      half
    );
    return {
      rows: [...older.rows, ...newer.rows],
      hasOlder: older.more,
      hasNewer: newer.more,
    };
  }
  const older = await pageFrom(
    db,
    conversationId,
    "older",
    anchor,
    false,
    limit
  );
  return { rows: older.rows, hasOlder: older.more, hasNewer: true };
};

export const historyState = (conversation: {
  readonly backfillCompletedAt: Date | null;
  readonly backfillPageToken: string | null;
  readonly backfillProgressAt: Date | null;
  readonly latestMessageAt: Date | null;
}) => {
  if (conversation.backfillCompletedAt !== null) {
    return { importing: false, cut: conversation.backfillPageToken !== null };
  }
  if (conversation.backfillPageToken) {
    return { importing: true, cut: false };
  }
  const reached =
    conversation.backfillProgressAt !== null ||
    conversation.latestMessageAt !== null;
  return { importing: !reached, cut: false };
};

export const threadRows = async (
  db: Db,
  conversationId: string,
  rootId: string
) =>
  db
    .select(messageColumns)
    .from(chatMessage)
    .where(
      and(
        eq(chatMessage.conversationId, conversationId),
        eq(chatMessage.threadRootId, rootId),
        ne(chatMessage.externalId, rootId)
      )
    )
    .orderBy(asc(chatMessage.sentAt), asc(chatMessage.externalId));

export const arrivedRows = (
  db: Db,
  conversationId: string,
  messageIds: readonly string[]
) =>
  db
    .select(messageColumns)
    .from(chatMessage)
    .where(
      and(
        eq(chatMessage.conversationId, conversationId),
        inArray(chatMessage.externalId, [...messageIds]),
        inStream
      )
    )
    .orderBy(asc(chatMessage.sentAt), asc(chatMessage.externalId));

export const anchorRow = async (
  db: Db,
  conversationId: string,
  messageId: string
) => {
  const [row] = await db
    .select(messageColumns)
    .from(chatMessage)
    .where(
      and(
        eq(chatMessage.conversationId, conversationId),
        eq(chatMessage.externalId, messageId)
      )
    );
  return row;
};

export const messagesAt = async (
  db: Db,
  refs: readonly {
    readonly conversationId: string;
    readonly externalId: string;
  }[]
): Promise<MessageRow[]> =>
  refs.length === 0
    ? []
    : await db
        .select(messageColumns)
        .from(chatMessage)
        .where(
          keyed(
            [chatMessage.conversationId, chatMessage.externalId],
            refs.map((ref) => [ref.conversationId, ref.externalId])
          )
        );

export const latestRepliesOf = async (
  db: Db,
  roots: readonly {
    readonly conversationId: string;
    readonly externalId: string;
  }[],
  latest: number
) => {
  if (roots.length === 0) {
    return new Map<string, MessageRow[]>();
  }
  const ranked = db
    .select({
      ...messageColumns,
      rank: sql<number>`row_number() over (
        partition by ${chatMessage.conversationId}, ${chatMessage.threadRootId}
        order by ${chatMessage.sentAt} desc, ${chatMessage.externalId} desc
      )`.as("rank"),
    })
    .from(chatMessage)
    .where(
      and(
        keyed(
          [chatMessage.conversationId, chatMessage.threadRootId],
          roots.map((root) => [root.conversationId, root.externalId])
        ),
        ne(chatMessage.externalId, chatMessage.threadRootId)
      )
    )
    .as("ranked");
  const rows = await db
    .select()
    .from(ranked)
    .where(lte(ranked.rank, latest))
    .orderBy(asc(ranked.sentAt), asc(ranked.externalId));
  return Map.groupBy(
    rows.map(({ rank: _rank, ...row }): MessageRow => row),
    (row) => messageKey(row.conversationId, row.threadRootId ?? "")
  );
};
