import { CAPABILITIES } from "@avazal/chat/capabilities";
import type { ChatChange } from "@avazal/chat/changes";
import { ChatStore } from "@avazal/chat/chat-store";
import { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatConversation,
  chatMembership,
  chatMessage,
} from "@avazal/db/schema";
import {
  ChatAccountId,
  type ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { and, between, eq, isNull, lt, or, sql } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Option, Schema } from "effect";
import { NEWEST_PAGE } from "./backfill";
import { MemberResolve } from "./member-resolve";
import { ProviderAccess, type SyncError } from "./provider-access";
import {
  type SyncConversation,
  SyncStore,
  type SyncWorkspace,
} from "./sync-store";

export interface ReconcileShape {
  readonly reconcile: (
    conversationId: ConversationId
  ) => Effect.Effect<void, SyncError>;
  readonly refreshReads: (
    accountId: ChatAccountId,
    conversationIds: readonly ConversationId[]
  ) => Effect.Effect<void, SyncError>;
}

export class Reconcile extends Context.Tag("@avazal/chat-sync/Reconcile")<
  Reconcile,
  ReconcileShape
>() {}

const toAccountId = Schema.decodeUnknownSync(ChatAccountId);

const pageWindow = (changes: readonly ChatChange[]) => {
  const sent = changes.flatMap((change) =>
    change._tag === "MessageUpserted" ? [change.message] : []
  );
  if (sent.length === 0) {
    return Option.none();
  }
  const times = sent.map((message) => message.sentAt.getTime());
  return Option.some({
    from: new Date(Math.min(...times)),
    to: new Date(Math.max(...times)),
    ids: new Set<string>(sent.map((message) => message.id)),
  });
};

const missedDeletes = (
  conversationId: ExternalId,
  stored: readonly string[],
  seen: ReadonlySet<string>,
  deletedAt: Date
): readonly ChatChange[] =>
  stored
    .filter((id) => !seen.has(id))
    .map((id) => ({
      _tag: "MessageDeleted",
      conversationId,
      messageId: ExternalId.make(id),
      deletedAt,
    }));

export const ReconcileLive = Layer.effect(
  Reconcile,
  Effect.gen(function* () {
    const db = yield* Database;
    const store = yield* SyncStore;
    const access = yield* ProviderAccess;
    const chatStore = yield* ChatStore;
    const members = yield* MemberResolve;

    const storedTopLevel = (
      conversationId: ConversationId,
      from: Date,
      to: Date
    ) =>
      Effect.promise(() =>
        db
          .select({ id: chatMessage.externalId })
          .from(chatMessage)
          .where(
            and(
              eq(chatMessage.conversationId, conversationId),
              between(chatMessage.sentAt, from, to),
              isNull(chatMessage.deletedAt),
              or(
                isNull(chatMessage.threadRootId),
                eq(chatMessage.threadRootId, chatMessage.externalId),
                sql`${chatMessage.isBroadcast}`
              )
            )
          )
      ).pipe(Effect.map((rows) => rows.map((row) => row.id)));

    const unreadAccounts = (conversationId: ConversationId) =>
      Effect.promise(() =>
        db
          .select({ accountId: chatMembership.accountId })
          .from(chatMembership)
          .innerJoin(chatAccount, eq(chatAccount.id, chatMembership.accountId))
          .innerJoin(
            chatConversation,
            eq(chatConversation.id, chatMembership.conversationId)
          )
          .where(
            and(
              eq(chatMembership.conversationId, conversationId),
              isNull(chatMembership.leftAt),
              eq(chatAccount.status, "active"),
              or(
                isNull(chatMembership.lastReadAt),
                lt(chatMembership.lastReadAt, chatConversation.latestMessageAt)
              )
            )
          )
      ).pipe(
        Effect.map((rows) => rows.map((row) => toAccountId(row.accountId)))
      );

    const withWorkspace = (
      workspaceId: SyncWorkspace["id"],
      use: (workspace: SyncWorkspace) => Effect.Effect<void, SyncError>
    ) =>
      Effect.flatMap(
        store.workspace(workspaceId),
        Option.match({ onNone: () => Effect.void, onSome: use })
      );

    const reconcile = (conversationId: ConversationId) =>
      Effect.gen(function* () {
        const conversation = yield* store.conversation(conversationId);
        if (
          Option.isNone(conversation) ||
          !(yield* store.importable(
            conversation.value.workspaceId,
            conversation.value.externalId
          ))
        ) {
          return;
        }
        const target = conversation.value;
        yield* withWorkspace(target.workspaceId, (workspace) =>
          Effect.gen(function* () {
            const page = yield* access.asAccount(
              workspace,
              target.accountId,
              (session) =>
                session.history(target.externalId, { limit: NEWEST_PAGE })
            );
            if (Option.isNone(page)) {
              return;
            }
            const window = pageWindow(page.value.changes);
            const now = new Date(yield* Clock.currentTimeMillis);
            const deletes = yield* Option.match(window, {
              onNone: () => Effect.succeed<readonly ChatChange[]>([]),
              onSome: ({ from, to, ids }) =>
                Effect.map(storedTopLevel(target.id, from, to), (stored) =>
                  missedDeletes(target.externalId, stored, ids, now)
                ),
            });
            yield* chatStore.apply(workspace.id, [
              ...page.value.changes,
              ...deletes,
            ]);
            yield* members.afterApply(workspace.id, page.value.changes);
            if (deletes.length > 0) {
              yield* Effect.logInfo("reconcile found missed deletes").pipe(
                Effect.annotateLogs({ deletes: deletes.length })
              );
            }
            if (CAPABILITIES[workspace.provider].readState === "write+poll") {
              yield* Effect.forEach(
                yield* unreadAccounts(target.id),
                (accountId) =>
                  refreshIn(workspace, accountId, [{ ...target, accountId }]),
                { discard: true }
              );
            }
          })
        );
      }).pipe(
        Effect.withSpan("Reconcile.reconcile"),
        Effect.annotateLogs({ conversationId })
      );

    const refreshIn = (
      workspace: SyncWorkspace,
      accountId: ChatAccountId,
      targets: readonly SyncConversation[]
    ) =>
      access.asAccount(workspace, accountId, (session) =>
        Effect.forEach(
          targets,
          (conversation) =>
            session.conversationInfo(conversation.externalId).pipe(
              Effect.flatMap((page) =>
                chatStore.apply(workspace.id, page.changes)
              ),
              Effect.catchTag("Transient", (error) =>
                Effect.logWarning("read refresh skipped").pipe(
                  Effect.annotateLogs({ reason: error.reason })
                )
              )
            ),
          { discard: true }
        )
      );

    const refreshReads = (
      accountId: ChatAccountId,
      conversationIds: readonly ConversationId[]
    ) =>
      Effect.gen(function* () {
        const owned = yield* store.accountConversations(accountId);
        const wanted = new Set<string>(conversationIds);
        const targets = owned.filter((conversation) =>
          wanted.has(conversation.id)
        );
        const [first] = targets;
        if (first === undefined) {
          return;
        }
        yield* withWorkspace(first.workspaceId, (workspace) =>
          Effect.asVoid(refreshIn(workspace, accountId, targets))
        );
      }).pipe(
        Effect.withSpan("Reconcile.refreshReads"),
        Effect.annotateLogs({ accountId })
      );

    return Reconcile.of({ reconcile, refreshReads });
  })
);
