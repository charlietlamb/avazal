import { CAPABILITIES } from "@avazal/chat/domain/capabilities";
import type { ChatChange } from "@avazal/chat/domain/changes";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import {
  type ChatAccountId,
  type ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { Clock, Context, Effect, Layer, Option } from "effect";
import { NEWEST_PAGE } from "../backfill/backfill";
import { ChatJobs } from "../chat-jobs";
import { ProviderAccess, type SyncError } from "../connections/provider-access";
import { MemberResolve } from "../directory/member-resolve";
import {
  type SyncConversation,
  SyncStore,
  type SyncWorkspace,
} from "../sync-store";
import { taskSnapshots } from "../tasks/task-snapshots";
import { ReconcileStore } from "./reconcile-store";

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

const pageWindow = (changes: readonly ChatChange[]) => {
  const sent = changes.flatMap((change) =>
    change._tag === "MessageUpserted" ? [change.message] : []
  );
  sent.sort(
    (left, right) =>
      left.sentAt.getTime() - right.sentAt.getTime() ||
      (left.id < right.id ? -1 : Number(left.id > right.id))
  );
  const from = sent[0];
  const to = sent.at(-1);
  return from === undefined || to === undefined
    ? Option.none()
    : Option.some({
        from,
        to,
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

const HISTORY_START = { id: "", sentAt: new Date(0) };

const THREAD_FETCHES_PER_RECONCILE = 5;

const threadRoots = (changes: readonly ChatChange[]) =>
  changes
    .flatMap((change) =>
      change._tag === "MessageUpserted" &&
      change.message.thread !== null &&
      change.message.thread.rootId === change.message.id &&
      change.message.thread.replyCount > 0
        ? [change.message.thread]
        : []
    )
    .sort(
      (left, right) =>
        (right.latestReplyAt?.getTime() ?? 0) -
        (left.latestReplyAt?.getTime() ?? 0)
    );

export const ReconcileLive = Layer.effect(
  Reconcile,
  Effect.gen(function* () {
    const store = yield* SyncStore;
    const queries = yield* ReconcileStore;
    const access = yield* ProviderAccess;
    const chatStore = yield* ChatStore;
    const members = yield* MemberResolve;
    const tasks = yield* taskSnapshots;
    const jobs = yield* ChatJobs;

    const fetchIncompleteThreads = (
      target: SyncConversation,
      changes: readonly ChatChange[]
    ) =>
      Effect.gen(function* () {
        const roots = threadRoots(changes);
        const stored = yield* queries.storedReplyCounts(
          target.id,
          roots.map((root) => root.rootId)
        );
        const incomplete = roots
          .filter((root) => (stored.get(root.rootId) ?? 0) < root.replyCount)
          .slice(0, THREAD_FETCHES_PER_RECONCILE);
        yield* Effect.forEach(
          incomplete,
          (root) =>
            jobs
              .enqueue({
                _tag: "ChatFetchReplies",
                workspaceId: target.workspaceId,
                conversationId: target.externalId,
                rootId: root.rootId,
              })
              .pipe(Effect.ignoreLogged),
          { discard: true }
        );
        if (incomplete.length > 0) {
          yield* Effect.logInfo("reconcile found incomplete threads").pipe(
            Effect.annotateLogs({ threads: incomplete.length })
          );
        }
      });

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
            const page = yield* access
              .asAccount(workspace, target.accountId, (session) =>
                session.history(target.externalId, { limit: NEWEST_PAGE })
              )
              .pipe(
                Effect.catchTag("ProviderNotVisible", () => Effect.succeedNone)
              );
            if (Option.isNone(page)) {
              return;
            }
            const window = pageWindow(page.value.changes);
            const now = new Date(yield* Clock.currentTimeMillis);
            const deletes = yield* Option.match(window, {
              onNone: () => Effect.succeed<readonly ChatChange[]>([]),
              onSome: ({ from, to, ids }) =>
                Effect.map(
                  queries.storedTopLevel(
                    target.id,
                    Option.isSome(page.value.next) ? from : HISTORY_START,
                    to
                  ),
                  (stored) => missedDeletes(target.externalId, stored, ids, now)
                ),
            });
            yield* chatStore.apply(workspace.id, [
              ...page.value.changes,
              ...deletes,
            ]);
            yield* members.afterApply(workspace.id, page.value.changes);
            yield* tasks.seen(workspace.id, page.value.changes);
            yield* fetchIncompleteThreads(target, page.value.changes);
            if (deletes.length > 0) {
              yield* Effect.logInfo("reconcile found missed deletes").pipe(
                Effect.annotateLogs({ deletes: deletes.length })
              );
            }
            if (CAPABILITIES[workspace.provider].readState === "write+poll") {
              yield* Effect.forEach(
                yield* queries.unreadAccounts(target.id),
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
              Effect.catchTags({
                ProviderNotVisible: () => Effect.void,
                Transient: (error) =>
                  Effect.logWarning("read refresh skipped").pipe(
                    Effect.annotateLogs({ reason: error.reason })
                  ),
              })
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
