import { chatScope } from "@avazal/crypto/scope";
import type { ScopeKeys } from "@avazal/crypto/scope-keys";
import { scopedKeyring } from "@avazal/crypto/scoped-keyring";
import { Database } from "@avazal/db/client";
import { chatLater, chatMembership, chatMessage } from "@avazal/db/schema";
import {
  type ChatAccountId,
  type ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import type { ChatMessage } from "@avazal/schema/chat-message";
import {
  type LaterCounts,
  type LaterItem,
  type LaterKey,
  type LaterPage,
  LaterState,
  type SaveLaterRequest,
} from "@avazal/schema/chat-saved";
import type { Session } from "@avazal/schema/mail";
import { and, desc, eq, isNull, or, sql } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Option, Schema } from "effect";
import { hydrateMessages, membersOf } from "./hydrate";
import type { Db } from "./tx";
import { viewerIn, viewerOf } from "./viewer";

type LaterRow = typeof chatLater.$inferSelect;

const toConversationId = Schema.decodeUnknownSync(ConversationId);
const toExternalId = Schema.decodeSync(ExternalId);
const toState = Schema.decodeUnknownSync(LaterState);

const keyOf = (conversationId: string, messageId: string) =>
  `${conversationId}:${messageId}`;

const heldInMembership = and(
  eq(chatMembership.accountId, chatLater.accountId),
  eq(chatMembership.conversationId, chatLater.conversationId),
  isNull(chatMembership.leftAt)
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

const liveMessages = async (
  db: Db,
  keys: ScopeKeys,
  accountId: ChatAccountId,
  rows: readonly LaterRow[]
): Promise<ReadonlyMap<string, ChatMessage>> => {
  if (rows.length === 0) {
    return new Map();
  }
  const messages = await db
    .select()
    .from(chatMessage)
    .where(
      and(
        isNull(chatMessage.deletedAt),
        or(
          ...rows.map((row) =>
            and(
              eq(chatMessage.conversationId, row.conversationId),
              eq(chatMessage.externalId, row.messageId)
            )
          )
        )
      )
    );
  const hydrated = await hydrateMessages(db, keys, accountId, messages);
  return new Map(
    hydrated.map((message) => [
      keyOf(message.conversationId, message.id),
      message,
    ])
  );
};

const itemFromRow = (
  row: LaterRow,
  messages: ReadonlyMap<string, ChatMessage>
): LaterItem => ({
  conversationId: toConversationId(row.conversationId),
  messageId: toExternalId(row.messageId),
  state: toState(row.state),
  remindAt: row.remindAt,
  savedAt: row.savedAt,
  message: messages.get(keyOf(row.conversationId, row.messageId)) ?? null,
});

export interface ChatLaterShape {
  readonly list: (
    session: Session,
    workspaceId: ChatWorkspaceId,
    state: LaterState
  ) => Effect.Effect<Option.Option<LaterPage>>;
  readonly remove: (
    session: Session,
    key: LaterKey
  ) => Effect.Effect<Option.Option<void>>;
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
    const keyring = yield* scopedKeyring(chatScope);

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
        const keys = yield* keyring.one(workspaceId);
        return yield* Effect.promise(async () => {
          const [rows, counts] = await Promise.all([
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
              .orderBy(desc(chatLater.savedAt), desc(chatLater.messageId)),
            countsFor(viewer.accountId),
          ]);
          const later = rows.map((row) => row.later);
          const messages = await liveMessages(
            db,
            keys,
            viewer.accountId,
            later
          );
          return Option.some<LaterPage>({
            items: later.map((row) => itemFromRow(row, messages)),
            counts,
            members: await membersOf(db, keys, workspaceId, [
              ...messages.values(),
            ]),
          });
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
        const keys = yield* keyring.one(viewer.workspace.id);
        return yield* Effect.promise(async () => {
          const [row] = await db
            .insert(chatLater)
            .values({
              accountId: viewer.accountId,
              conversationId: request.conversationId,
              messageId: request.messageId,
              organizationId: session.organizationId,
              state: request.state ?? "in_progress",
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
                ...(request.state === undefined
                  ? {}
                  : { state: request.state }),
                ...(request.remindAt === undefined
                  ? {}
                  : { remindAt: request.remindAt }),
              },
            })
            .returning();
          if (row === undefined) {
            return Option.none<LaterItem>();
          }
          const messages = await liveMessages(db, keys, viewer.accountId, [
            row,
          ]);
          return Option.some(itemFromRow(row, messages));
        });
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

    return ChatLater.of({ list, save, remove });
  })
);
