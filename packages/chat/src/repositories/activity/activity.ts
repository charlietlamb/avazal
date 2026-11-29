import {
  chatActivityDone,
  chatConversation,
  chatMembership,
  chatMention,
  chatMessage,
  chatReaction,
  chatThreadState,
} from "@avazal/db/schema";
import type { ActivityKind, ActivityTab } from "@avazal/schema/chat/api/read";
import { type ExternalId, toExternalId } from "@avazal/schema/chat/ids";
import {
  activityDoneId,
  type DoneIndex,
  isActivityDone,
} from "@avazal/schema/chat/messages/saved";
import { and, desc, eq, inArray, isNull, ne, type SQL, sql } from "drizzle-orm";
import { Effect } from "effect";
import { messageKey } from "../../domain/messages/message-key";
import type { MessageRow } from "../db/rows";
import type { Db } from "../db/tx";
import type { Viewer } from "../db/viewer";
import { heldBy } from "../members/membership";
import { messagesAt } from "../messages/message-stream";
import { showsInChannelSql } from "../messages/message-visibility";

const LIMIT = 50;

const hitColumns = {
  conversationId: chatMessage.conversationId,
  externalId: chatMessage.externalId,
  sentAt: chatMessage.sentAt,
  authorExternalId: chatMessage.authorExternalId,
};

type HitRow = Pick<MessageRow, keyof typeof hitColumns>;

interface ActivityHit<Row = HitRow> {
  readonly actorId: ExternalId | null;
  readonly at: Date;
  readonly emoji: string | null;
  readonly kind: ActivityKind;
  readonly row: Row;
}

const visibleTo = (viewer: Viewer) =>
  and(
    eq(chatMembership.conversationId, chatMessage.conversationId),
    heldBy(viewer.accountId)
  );

const live = (viewer: Viewer) =>
  and(
    isNull(chatMessage.deletedAt),
    sql`${chatMessage.authorExternalId} is distinct from ${viewer.memberId}`
  );

const hit =
  (kind: ActivityKind) =>
  (row: HitRow): ActivityHit => ({
    kind,
    at: row.sentAt,
    row,
    actorId:
      row.authorExternalId === null ? null : toExternalId(row.authorExternalId),
    emoji: null,
  });

const MENTION_WINDOW = LIMIT * 4;

const mentions = async (db: Db, viewer: Viewer, targets: readonly string[]) => {
  const recent = db
    .select({
      conversationId: chatMention.conversationId,
      messageId: chatMention.messageId,
      sentAt: chatMention.sentAt,
    })
    .from(chatMention)
    .where(
      and(
        eq(chatMention.workspaceId, viewer.workspace.id),
        inArray(chatMention.target, [...targets])
      )
    )
    .orderBy(desc(chatMention.sentAt))
    .limit(MENTION_WINDOW)
    .as("recent_mentions");
  const rows = await db
    .select({ message: hitColumns })
    .from(recent)
    .innerJoin(
      chatMessage,
      and(
        eq(chatMessage.conversationId, recent.conversationId),
        eq(chatMessage.externalId, recent.messageId)
      )
    )
    .innerJoin(chatMembership, visibleTo(viewer))
    .where(live(viewer))
    .orderBy(desc(recent.sentAt));
  const seen = new Set<string>();
  return rows
    .filter((row) => {
      const key = messageKey(
        row.message.conversationId,
        row.message.externalId
      );
      const fresh = !seen.has(key);
      seen.add(key);
      return fresh;
    })
    .slice(0, LIMIT)
    .map((row) => hit("mention")(row.message));
};

const latestHits = (db: Db, viewer: Viewer, scope: SQL | undefined) =>
  db
    .select(hitColumns)
    .from(chatMessage)
    .where(and(scope, live(viewer)))
    .orderBy(desc(chatMessage.sentAt))
    .limit(LIMIT)
    .as("latest");

const hitsOf = (latest: ReturnType<typeof latestHits>) => ({
  conversationId: latest.conversationId,
  externalId: latest.externalId,
  sentAt: latest.sentAt,
  authorExternalId: latest.authorExternalId,
});

const replies = async (db: Db, viewer: Viewer) => {
  const latest = latestHits(
    db,
    viewer,
    and(
      eq(chatMessage.conversationId, chatThreadState.conversationId),
      eq(chatMessage.threadRootId, chatThreadState.rootMessageId),
      ne(chatMessage.externalId, chatThreadState.rootMessageId)
    )
  );
  const rows = await db
    .select(hitsOf(latest))
    .from(chatThreadState)
    .innerJoin(
      chatMembership,
      and(
        eq(chatMembership.conversationId, chatThreadState.conversationId),
        heldBy(viewer.accountId)
      )
    )
    .crossJoinLateral(latest)
    .where(
      and(
        eq(chatThreadState.accountId, viewer.accountId),
        eq(chatThreadState.following, true)
      )
    )
    .orderBy(desc(latest.sentAt))
    .limit(LIMIT);
  return rows.map(hit("reply"));
};

const reactions = async (db: Db, viewer: Viewer) => {
  const rows = await db
    .select({
      message: hitColumns,
      memberId: chatReaction.memberExternalId,
      emoji: chatReaction.emoji,
      at: chatReaction.createdAt,
    })
    .from(chatReaction)
    .innerJoin(
      chatMessage,
      and(
        eq(chatMessage.conversationId, chatReaction.conversationId),
        eq(chatMessage.externalId, chatReaction.messageId)
      )
    )
    .innerJoin(chatMembership, visibleTo(viewer))
    .where(
      and(
        eq(chatReaction.workspaceId, viewer.workspace.id),
        eq(chatReaction.messageAuthorExternalId, viewer.memberId),
        ne(chatReaction.memberExternalId, viewer.memberId),
        isNull(chatMessage.deletedAt)
      )
    )
    .orderBy(desc(chatReaction.createdAt))
    .limit(LIMIT);
  return rows.map(
    (row): ActivityHit => ({
      kind: "reaction",
      at: row.at,
      row: row.message,
      actorId: toExternalId(row.memberId),
      emoji: row.emoji,
    })
  );
};

const directMessages = async (db: Db, viewer: Viewer) => {
  const latest = latestHits(
    db,
    viewer,
    and(eq(chatMessage.conversationId, chatConversation.id), showsInChannelSql)
  );
  const rows = await db
    .select(hitsOf(latest))
    .from(chatMembership)
    .innerJoin(
      chatConversation,
      and(
        eq(chatConversation.id, chatMembership.conversationId),
        inArray(chatConversation.kind, ["dm", "group"])
      )
    )
    .crossJoinLateral(latest)
    .where(heldBy(viewer.accountId))
    .orderBy(desc(latest.sentAt))
    .limit(LIMIT);
  return rows.map(hit("dm"));
};

const sources: Record<
  ActivityKind,
  (db: Db, viewer: Viewer, targets: readonly string[]) => Promise<ActivityHit[]>
> = {
  mention: mentions,
  reply: replies,
  reaction: reactions,
  dm: directMessages,
};

const kindsFor: Record<ActivityTab, readonly ActivityKind[]> = {
  all: ["mention", "reply", "reaction", "dm"],
  mentions: ["mention"],
  threads: ["reply"],
  reactions: ["reaction"],
  dms: ["dm"],
};

const doneFor = async (db: Db, viewer: Viewer): Promise<DoneIndex> => {
  const rows = await db
    .select({
      conversationId: chatActivityDone.conversationId,
      messageId: chatActivityDone.messageId,
      doneAt: chatActivityDone.doneAt,
    })
    .from(chatActivityDone)
    .where(eq(chatActivityDone.accountId, viewer.accountId));
  return new Map(rows.map((row) => [activityDoneId(row), row.doneAt]));
};

const notDone = (done: DoneIndex) => (hit: ActivityHit) =>
  !isActivityDone(
    done,
    {
      conversationId: hit.row.conversationId,
      messageId: hit.row.externalId,
    },
    hit.at
  );

const ALL_KINDS = kindsFor.all;

const inTab = (hits: readonly ActivityHit[], tab: ActivityTab) =>
  hits.filter((hit) => kindsFor[tab].includes(hit.kind)).slice(0, LIMIT);

export const activityHits = (
  db: Db,
  viewer: Viewer,
  targets: readonly string[],
  tab: ActivityTab
) =>
  Effect.gen(function* () {
    const [found, done] = yield* Effect.all(
      [
        Effect.forEach(
          ALL_KINDS,
          (kind) =>
            Effect.promise(() => sources[kind](db, viewer, targets)).pipe(
              Effect.withSpan(`ChatActivity.${kind}`)
            ),
          { concurrency: "unbounded" }
        ),
        Effect.promise(() => doneFor(db, viewer)),
      ],
      { concurrency: "unbounded" }
    );
    const hits = found
      .flat()
      .filter(notDone(done))
      .sort((left, right) => right.at.getTime() - left.at.getTime());
    const shown = inTab(hits, tab);
    const rows = new Map(
      (yield* Effect.promise(() =>
        messagesAt(
          db,
          shown.map((entry) => entry.row)
        )
      )).map((row) => [messageKey(row.conversationId, row.externalId), row])
    );
    return {
      counts: {
        all: inTab(hits, "all").length,
        dms: inTab(hits, "dms").length,
        mentions: inTab(hits, "mentions").length,
        threads: inTab(hits, "threads").length,
      },
      hits: shown.flatMap((entry): ActivityHit<MessageRow>[] => {
        const row = rows.get(
          messageKey(entry.row.conversationId, entry.row.externalId)
        );
        return row === undefined ? [] : [{ ...entry, row }];
      }),
    };
  });
