import { Database } from "@avazal/db/client";
import { chatActivityDone } from "@avazal/db/schema";
import {
  type ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import type {
  ActivityDone,
  ActivityDoneKey,
  ActivityDonePage,
} from "@avazal/schema/chat-saved";
import type { Session } from "@avazal/schema/principal";
import { and, desc, eq } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Option, Schema } from "effect";
import { viewerIn, viewerOf } from "./viewer";

type DoneRow = typeof chatActivityDone.$inferSelect;

const toConversationId = Schema.decodeUnknownSync(ConversationId);
const toExternalId = Schema.decodeSync(ExternalId);

const doneFromRow = (row: DoneRow): ActivityDone => ({
  conversationId: toConversationId(row.conversationId),
  messageId: toExternalId(row.messageId),
  doneAt: row.doneAt,
});

export interface ChatActivityDoneShape {
  readonly list: (
    session: Session,
    workspaceId: ChatWorkspaceId
  ) => Effect.Effect<Option.Option<ActivityDonePage>>;
  readonly markDone: (
    session: Session,
    key: ActivityDoneKey
  ) => Effect.Effect<Option.Option<ActivityDone>>;
  readonly undo: (
    session: Session,
    key: ActivityDoneKey
  ) => Effect.Effect<Option.Option<void>>;
}

export class ChatActivityDone extends Context.Tag(
  "@avazal/chat/ChatActivityDone"
)<ChatActivityDone, ChatActivityDoneShape>() {}

export const ChatActivityDoneLive = Layer.effect(
  ChatActivityDone,
  Effect.gen(function* () {
    const db = yield* Database;

    const list = (session: Session, workspaceId: ChatWorkspaceId) =>
      Effect.promise(async () => {
        const viewer = await viewerIn(db, session, workspaceId);
        if (viewer === undefined) {
          return Option.none<ActivityDonePage>();
        }
        const rows = await db
          .select()
          .from(chatActivityDone)
          .where(eq(chatActivityDone.accountId, viewer.accountId))
          .orderBy(desc(chatActivityDone.doneAt));
        return Option.some<ActivityDonePage>({ items: rows.map(doneFromRow) });
      }).pipe(
        Effect.withSpan("ChatActivityDone.list"),
        Effect.annotateLogs({ workspaceId })
      );

    const markDone = (session: Session, key: ActivityDoneKey) =>
      Effect.gen(function* () {
        const doneAt = new Date(yield* Clock.currentTimeMillis);
        return yield* Effect.promise(async () => {
          const viewer = await viewerOf(db, session, key.conversationId);
          if (viewer === undefined) {
            return Option.none<ActivityDone>();
          }
          const [row] = await db
            .insert(chatActivityDone)
            .values({
              accountId: viewer.accountId,
              conversationId: key.conversationId,
              messageId: key.messageId,
              organizationId: session.organizationId,
              doneAt,
            })
            .onConflictDoUpdate({
              target: [
                chatActivityDone.accountId,
                chatActivityDone.conversationId,
                chatActivityDone.messageId,
              ],
              set: { doneAt },
            })
            .returning();
          return Option.fromNullable(row).pipe(Option.map(doneFromRow));
        });
      }).pipe(
        Effect.withSpan("ChatActivityDone.markDone"),
        Effect.annotateLogs({
          conversationId: key.conversationId,
          messageId: key.messageId,
        })
      );

    const undo = (session: Session, key: ActivityDoneKey) =>
      Effect.promise(async () => {
        const viewer = await viewerOf(db, session, key.conversationId);
        if (viewer === undefined) {
          return Option.none<void>();
        }
        await db
          .delete(chatActivityDone)
          .where(
            and(
              eq(chatActivityDone.accountId, viewer.accountId),
              eq(chatActivityDone.conversationId, key.conversationId),
              eq(chatActivityDone.messageId, key.messageId)
            )
          );
        return Option.some<void>(undefined);
      }).pipe(
        Effect.withSpan("ChatActivityDone.undo"),
        Effect.annotateLogs({
          conversationId: key.conversationId,
          messageId: key.messageId,
        })
      );

    return ChatActivityDone.of({ list, markDone, undo });
  })
);
