import { chatScope } from "@avazal/crypto/scope";
import { sealedTable } from "@avazal/crypto/sealed-table";
import { SealedTables } from "@avazal/crypto/sealed-tables";
import { Database } from "@avazal/db/client";
import { chatScheduledMetadata } from "@avazal/db/schema";
import {
  type ScheduledMessage,
  ScheduleMessageRequest,
} from "@avazal/schema/chat-api";
import type { ConversationId, ExternalId } from "@avazal/schema/chat-ids";
import { and, eq, inArray } from "drizzle-orm";
import { Context, Effect, Layer } from "effect";
import type { Viewer } from "./viewer";

export const ScheduledMetadata = sealedTable(chatScheduledMetadata, {
  scope: ["workspaceId", chatScope],
  rowId: ["accountId", "scheduledId"],
  cells: { request: ScheduleMessageRequest },
});

export class ChatScheduledMetadata extends Context.Tag(
  "@avazal/chat/ChatScheduledMetadata"
)<
  ChatScheduledMetadata,
  {
    readonly snapshot: (viewer: Viewer) => Effect.Effect<readonly string[]>;
    readonly prune: (
      viewer: Viewer,
      snapshot: readonly string[],
      liveIds: readonly string[]
    ) => Effect.Effect<void>;
    readonly save: (
      viewer: Viewer,
      message: ScheduledMessage,
      request: ScheduleMessageRequest
    ) => Effect.Effect<void>;
    readonly merge: (
      viewer: Viewer,
      messages: readonly ScheduledMessage[]
    ) => Effect.Effect<readonly ScheduledMessage[]>;
    readonly remove: (
      viewer: Viewer,
      conversationId: ConversationId,
      scheduledId: ExternalId
    ) => Effect.Effect<void>;
  }
>() {}

export const ChatScheduledMetadataLive = Layer.effect(
  ChatScheduledMetadata,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    return ChatScheduledMetadata.of({
      snapshot: (viewer) =>
        Effect.promise(async () =>
          (
            await db
              .select({ id: chatScheduledMetadata.scheduledId })
              .from(chatScheduledMetadata)
              .where(eq(chatScheduledMetadata.accountId, viewer.accountId))
          ).map((row) => row.id)
        ).pipe(Effect.withSpan("ChatScheduledMetadata.snapshot")),
      prune: (viewer, snapshot, liveIds) =>
        Effect.gen(function* () {
          const live = new Set(liveIds);
          const absent = snapshot.filter((id) => !live.has(id));
          if (absent.length) {
            yield* Effect.promise(() =>
              db
                .delete(chatScheduledMetadata)
                .where(
                  and(
                    eq(chatScheduledMetadata.accountId, viewer.accountId),
                    inArray(chatScheduledMetadata.scheduledId, absent)
                  )
                )
            );
          }
        }).pipe(Effect.withSpan("ChatScheduledMetadata.prune")),
      save: (viewer, message, request) =>
        Effect.gen(function* () {
          const rows = yield* sealed.seal(ScheduledMetadata, [
            {
              workspaceId: viewer.workspace.id,
              organizationId: viewer.workspace.organizationId,
              accountId: viewer.accountId,
              scheduledId: message.id,
              conversationId: message.conversationId,
              sendAt: message.sendAt,
              request,
            },
          ]);
          const row = rows[0];
          if (row === undefined) {
            return yield* Effect.dieMessage(
              "Missing sealed scheduled metadata"
            );
          }
          yield* Effect.promise(() =>
            db
              .insert(chatScheduledMetadata)
              .values(row)
              .onConflictDoUpdate({
                target: [
                  chatScheduledMetadata.accountId,
                  chatScheduledMetadata.scheduledId,
                ],
                set: {
                  request: row.request,
                  sendAt: row.sendAt,
                  conversationId: row.conversationId,
                },
              })
          );
        }).pipe(Effect.withSpan("ChatScheduledMetadata.save")),
      merge: (viewer, messages) =>
        Effect.gen(function* () {
          if (messages.length === 0) {
            return messages;
          }
          const rows = yield* Effect.promise(() =>
            db
              .select()
              .from(chatScheduledMetadata)
              .where(
                and(
                  eq(chatScheduledMetadata.accountId, viewer.accountId),
                  inArray(
                    chatScheduledMetadata.scheduledId,
                    messages.map((message) => message.id)
                  )
                )
              )
          );
          const opened = yield* sealed.open(
            ScheduledMetadata,
            rows.map((row) => ({ ...row, workspaceId: viewer.workspace.id }))
          );
          const byId = new Map(opened.map((row) => [row.scheduledId, row]));
          return messages.map((message) => {
            const saved = byId.get(message.id);
            return saved &&
              saved.conversationId === message.conversationId &&
              saved.sendAt.getTime() === message.sendAt.getTime()
              ? {
                  ...message,
                  content: saved.request.content,
                  threadRootId: saved.request.threadRootId ?? null,
                  threadUnknown: undefined,
                }
              : message;
          });
        }).pipe(Effect.withSpan("ChatScheduledMetadata.merge")),
      remove: (viewer, conversationId, scheduledId) =>
        Effect.promise(() =>
          db
            .delete(chatScheduledMetadata)
            .where(
              and(
                eq(chatScheduledMetadata.accountId, viewer.accountId),
                eq(chatScheduledMetadata.conversationId, conversationId),
                eq(chatScheduledMetadata.scheduledId, scheduledId)
              )
            )
        ).pipe(Effect.asVoid, Effect.withSpan("ChatScheduledMetadata.remove")),
    });
  })
);
