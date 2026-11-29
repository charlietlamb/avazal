import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { chatLater, chatMembership, chatMessage } from "@avazal/db/schema";
import {
  type ChatAccountId,
  type ChatWorkspaceId,
  type ConversationId,
  type ExternalId,
  toConversationId,
  toExternalId,
} from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type {
  LaterCounts,
  LaterItem,
  LaterKey,
  LaterPage,
  LaterState,
  SaveLaterRequest,
} from "@avazal/schema/chat/messages/saved";
import type { Session } from "@avazal/schema/principal";
import { and, desc, eq, isNull, not, sql } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Option, PubSub } from "effect";
import { messageKey } from "../../domain/messages/message-key";
import { ReminderChanges } from "../../services/reminder-changes";
import { keyed } from "../db/keyed";
import type { Db } from "../db/tx";
import { viewerIn, viewerOf } from "../db/viewer";
import { hydrateMessages, membersOf } from "../hydrate/hydrate";
import { heldBy } from "../members/membership";

type LaterRow = typeof chatLater.$inferSelect;

const heldInMembership = and(
  heldBy(chatLater.accountId),
  eq(chatMembership.conversationId, chatLater.conversationId)
);

const countIn = (state: LaterState) =>
  sql<number>`count(*) filter (where ${chatLater.state} = ${state})`.mapWith(
    Number
  );

const EMPTY_COUNTS: LaterCounts = {
  in_progress: 0,
  archived: 0,
  completed: 0,
};

const liveMessages = (
  db: Db,
  sealed: typeof SealedTables.Service,
  accountId: ChatAccountId,
  rows: readonly LaterRow[]
): Effect.Effect<ReadonlyMap<string, ChatMessage>> =>
  Effect.gen(function* () {
    if (rows.length === 0) {
      return new Map();
    }
    const messages = yield* Effect.promise(() =>
      db
        .select()
        .from(chatMessage)
        .where(
          and(
            isNull(chatMessage.deletedAt),
            keyed(
              [chatMessage.conversationId, chatMessage.externalId],
              rows.map((row) => [row.conversationId, row.messageId])
            )
          )
        )
    );
    const hydrated = yield* hydrateMessages(db, sealed, accountId, messages);
    return new Map(
      hydrated.map((message) => [
        messageKey(message.conversationId, message.id),
        message,
      ])
    );
  });

const itemFromRow = (
  row: LaterRow,
  messages: ReadonlyMap<string, ChatMessage>
): LaterItem => ({
  conversationId: toConversationId(row.conversationId),
  messageId: toExternalId(row.messageId),
  state: row.state,
  source: row.source,
  remindAt: row.remindAt,
  savedAt: row.savedAt,
  message: messages.get(messageKey(row.conversationId, row.messageId)) ?? null,
});

export interface SlackLaterRow {
  readonly conversationId: ConversationId;
  readonly messageId: ExternalId;
  readonly remindAt: Date | null;
  readonly savedAt: Date;
  readonly state: LaterState;
}

export interface ChatLaterShape {
  readonly list: (
    session: Session,
    workspaceId: ChatWorkspaceId,
    state: LaterState
  ) => Effect.Effect<Option.Option<LaterPage>>;
  readonly reminder: (
    session: Session,
    key: LaterKey
  ) => Effect.Effect<Option.Option<{ readonly remindAt: Date | null }>>;
  readonly remove: (
    session: Session,
    key: LaterKey
  ) => Effect.Effect<Option.Option<void>>;
  /* Replaces every Slack-owned item for the account; Avazal-only items are untouched. */
  readonly replaceSlack: (
    owner: {
      readonly accountId: ChatAccountId;
      readonly organizationId: string;
    },
    items: readonly SlackLaterRow[]
  ) => Effect.Effect<{ readonly removed: number }>;
  readonly save: (
    session: Session,
    request: SaveLaterRequest
  ) => Effect.Effect<Option.Option<LaterItem>>;
}

export class ChatLater extends Context.Tag("@avazal/chat/ChatLater")<
  ChatLater,
  ChatLaterShape
>() {}

export const ChatLaterLive = Layer.effect(
  ChatLater,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const reminderChanges = yield* ReminderChanges;

    const countsFor = async (
      accountId: ChatAccountId
    ): Promise<LaterCounts> => {
      const [row] = await db
        .select({
          in_progress: countIn("in_progress"),
          archived: countIn("archived"),
          completed: countIn("completed"),
        })
        .from(chatLater)
        .innerJoin(chatMembership, heldInMembership)
        .where(eq(chatLater.accountId, accountId));
      return row ?? EMPTY_COUNTS;
    };

    const list = (
      session: Session,
      workspaceId: ChatWorkspaceId,
      state: LaterState
    ) =>
      Effect.gen(function* () {
        const viewer = yield* Effect.promise(() =>
          viewerIn(db, session, workspaceId)
        );
        if (viewer === undefined) {
          return Option.none<LaterPage>();
        }
        const [rows, counts] = yield* Effect.all(
          [
            Effect.promise(() =>
              db
                .select({ later: chatLater })
                .from(chatLater)
                .innerJoin(chatMembership, heldInMembership)
                .where(
                  and(
                    eq(chatLater.accountId, viewer.accountId),
                    eq(chatLater.state, state)
                  )
                )
                .orderBy(desc(chatLater.savedAt), desc(chatLater.messageId))
            ),
            Effect.promise(() => countsFor(viewer.accountId)),
          ],
          { concurrency: "unbounded" }
        );
        const later = rows.map((row) => row.later);
        const messages = yield* liveMessages(
          db,
          sealed,
          viewer.accountId,
          later
        );
        return Option.some<LaterPage>({
          items: later.map((row) => itemFromRow(row, messages)),
          counts,
          members: yield* membersOf(db, sealed, workspaceId, [
            ...messages.values(),
          ]),
        });
      }).pipe(
        Effect.withSpan("ChatLater.list"),
        Effect.annotateLogs({ workspaceId, state })
      );

    const save = (session: Session, request: SaveLaterRequest) =>
      Effect.gen(function* () {
        const now = new Date(yield* Clock.currentTimeMillis);
        const viewer = yield* Effect.promise(() =>
          viewerOf(db, session, request.conversationId)
        );
        if (viewer === undefined) {
          return Option.none<LaterItem>();
        }
        const [row] = yield* Effect.promise(() =>
          db
            .insert(chatLater)
            .values({
              accountId: viewer.accountId,
              conversationId: request.conversationId,
              messageId: request.messageId,
              organizationId: session.organizationId,
              state: request.state ?? "in_progress",
              source: request.source ?? "avazal",
              remindAt: request.remindAt ?? null,
              savedAt: now,
              updatedAt: now,
            })
            .onConflictDoUpdate({
              target: [
                chatLater.accountId,
                chatLater.conversationId,
                chatLater.messageId,
              ],
              set: {
                updatedAt: now,
                ...(request.source === undefined
                  ? {}
                  : { source: request.source }),
                ...(request.state === undefined
                  ? {}
                  : { state: request.state }),
                ...(request.remindAt === undefined
                  ? {}
                  : { remindAt: request.remindAt }),
              },
            })
            .returning()
        );
        if (row === undefined) {
          return Option.none<LaterItem>();
        }
        const messages = yield* liveMessages(db, sealed, viewer.accountId, [
          row,
        ]);
        return Option.some(itemFromRow(row, messages));
      }).pipe(
        Effect.withSpan("ChatLater.save"),
        Effect.annotateLogs({
          conversationId: request.conversationId,
          messageId: request.messageId,
        })
      );

    const remove = (session: Session, key: LaterKey) =>
      Effect.promise(async () => {
        const viewer = await viewerOf(db, session, key.conversationId);
        if (viewer === undefined) {
          return Option.none<void>();
        }
        await db
          .delete(chatLater)
          .where(
            and(
              eq(chatLater.accountId, viewer.accountId),
              eq(chatLater.conversationId, key.conversationId),
              eq(chatLater.messageId, key.messageId)
            )
          );
        return Option.some<void>(undefined);
      }).pipe(
        Effect.withSpan("ChatLater.remove"),
        Effect.annotateLogs({
          conversationId: key.conversationId,
          messageId: key.messageId,
        })
      );

    const reminder = (session: Session, key: LaterKey) =>
      Effect.promise(async () => {
        const viewer = await viewerOf(db, session, key.conversationId);
        if (viewer === undefined) {
          return Option.none();
        }
        const [row] = await db
          .select({ remindAt: chatLater.remindAt })
          .from(chatLater)
          .where(
            and(
              eq(chatLater.accountId, viewer.accountId),
              eq(chatLater.conversationId, key.conversationId),
              eq(chatLater.messageId, key.messageId)
            )
          );
        return Option.fromNullable(row);
      }).pipe(Effect.withSpan("ChatLater.reminder"));

    const replaceSlack = (
      owner: {
        readonly accountId: ChatAccountId;
        readonly organizationId: string;
      },
      items: readonly SlackLaterRow[]
    ) =>
      Effect.gen(function* () {
        const now = new Date(yield* Clock.currentTimeMillis);
        return yield* Effect.promise(() =>
          db.transaction(async (tx) => {
            if (items.length > 0) {
              await tx
                .insert(chatLater)
                .values(
                  items.map((item) => ({
                    accountId: owner.accountId,
                    organizationId: owner.organizationId,
                    conversationId: item.conversationId,
                    messageId: item.messageId,
                    state: item.state,
                    source: "slack" as const,
                    remindAt: item.remindAt,
                    savedAt: item.savedAt,
                    updatedAt: now,
                  }))
                )
                .onConflictDoUpdate({
                  target: [
                    chatLater.accountId,
                    chatLater.conversationId,
                    chatLater.messageId,
                  ],
                  set: {
                    state: sql`excluded.state`,
                    source: sql`excluded.source`,
                    remindAt: sql`excluded.remind_at`,
                    savedAt: sql`excluded.saved_at`,
                    updatedAt: now,
                  },
                  setWhere: sql`(${chatLater.state}, ${chatLater.source}, ${chatLater.remindAt}, ${chatLater.savedAt}) is distinct from (excluded.state, excluded.source, excluded.remind_at, excluded.saved_at)`,
                });
            }
            const kept = items.map((item) => [
              item.conversationId,
              item.messageId,
            ]);
            const removed = await tx
              .delete(chatLater)
              .where(
                and(
                  eq(chatLater.accountId, owner.accountId),
                  eq(chatLater.source, "slack"),
                  ...(kept.length === 0
                    ? []
                    : [
                        not(
                          keyed(
                            [chatLater.conversationId, chatLater.messageId],
                            kept
                          )
                        ),
                      ])
                )
              )
              .returning({ messageId: chatLater.messageId });
            return { removed: removed.length };
          })
        );
      }).pipe(
        Effect.withSpan("ChatLater.replaceSlack"),
        Effect.annotateLogs({ count: items.length })
      );

    const announce = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
      Effect.tap(effect, () => PubSub.publish(reminderChanges, undefined));

    return ChatLater.of({
      list,
      reminder,
      remove: (session, key) => announce(remove(session, key)),
      save: (session, request) => announce(save(session, request)),
      replaceSlack: (owner, items) => announce(replaceSlack(owner, items)),
    });
  })
);
