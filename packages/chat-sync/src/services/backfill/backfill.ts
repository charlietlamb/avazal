import type { ChatChange } from "@avazal/chat/domain/changes";
import type { ChangePage } from "@avazal/chat/ports/chat-provider-types";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import {
  ALL_HISTORY_STORED_DAYS,
  DEFAULT_HISTORY_DAYS,
} from "@avazal/schema/chat/chat";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import { Clock, Context, Duration, Effect, Layer, Option } from "effect";
import { ChatJobs } from "../chat-jobs";
import { ProviderAccess, type SyncError } from "../connections/provider-access";
import { MemberResolve } from "../directory/member-resolve";
import { ReconcileStore } from "../reconcile/reconcile-store";
import { SyncStore } from "../sync-store";
import { taskSnapshots } from "../tasks/task-snapshots";
import { BackfillStore } from "./backfill-store";

export const NEWEST_PAGE = 100;

const oldestSent = (changes: readonly ChatChange[]) =>
  changes.reduce<number>(
    (oldest, change) =>
      change._tag === "MessageUpserted"
        ? Math.min(oldest, change.message.sentAt.getTime())
        : oldest,
    Number.POSITIVE_INFINITY
  );

interface HistoryLimits {
  readonly historyDays: number | null;
  readonly retentionDays: number | null;
}

const depthDays = (historyDays: number | null) => {
  if (historyDays === null) {
    return DEFAULT_HISTORY_DAYS;
  }
  return historyDays === ALL_HISTORY_STORED_DAYS ? null : historyDays;
};

export const historyCutoff = (limits: HistoryLimits) =>
  Effect.map(Clock.currentTimeMillis, (now) => {
    const days = [depthDays(limits.historyDays), limits.retentionDays].filter(
      (value): value is number => value !== null
    );
    return days.length === 0
      ? Option.none<number>()
      : Option.some(now - Duration.toMillis(Duration.days(Math.min(...days))));
  });

export const pastCutoff = (
  changes: readonly ChatChange[],
  cutoff: Option.Option<number>
) => Option.exists(cutoff, (limit) => oldestSent(changes) < limit);

export interface BackfillShape {
  readonly step: (
    workspaceId: ChatWorkspaceId,
    only: Option.Option<ConversationId>
  ) => Effect.Effect<boolean, SyncError>;
}

export class Backfill extends Context.Tag("@avazal/chat-sync/Backfill")<
  Backfill,
  BackfillShape
>() {}

export const BackfillLive = Layer.effect(
  Backfill,
  Effect.gen(function* () {
    const store = yield* SyncStore;
    const backfills = yield* BackfillStore;
    const access = yield* ProviderAccess;
    const chatStore = yield* ChatStore;
    const jobs = yield* ChatJobs;
    const members = yield* MemberResolve;
    const tasks = yield* taskSnapshots;
    const reconcileStore = yield* ReconcileStore;

    const refreshCursors = (conversationId: ConversationId) =>
      Effect.flatMap(
        reconcileStore.unreadAccounts(conversationId),
        (accounts) =>
          Effect.forEach(
            accounts,
            (accountId) =>
              jobs
                .enqueue({
                  _tag: "ChatRefreshReads",
                  accountId,
                  conversationIds: [conversationId],
                })
                .pipe(Effect.ignoreLogged),
            { discard: true }
          )
      );

    const step = (
      workspaceId: ChatWorkspaceId,
      only: Option.Option<ConversationId>
    ) =>
      Effect.gen(function* () {
        const workspace = yield* store.workspace(workspaceId);
        if (Option.isNone(workspace)) {
          return false;
        }
        const provider = yield* access.provider(workspace.value.provider);
        const item = yield* backfills.next(
          workspaceId,
          only,
          Option.isSome(only) || !provider.historyThrottled
        );
        if (Option.isNone(item)) {
          yield* Effect.logInfo("chat history backfill finished");
          return false;
        }
        const { conversation, before } = item.value;
        const cutoff = yield* historyCutoff(workspace.value);
        const page = yield* access
          .asAccount(workspace.value, conversation.accountId, (session) =>
            session.history(conversation.externalId, {
              limit: NEWEST_PAGE,
              ...Option.match(before, {
                onNone: () => ({}),
                onSome: (id) => ({ before: id }),
              }),
            })
          )
          .pipe(
            Effect.catchTag("ProviderNotVisible", () =>
              Effect.succeed(
                Option.some<ChangePage>({ changes: [], next: Option.none() })
              )
            )
          );
        if (Option.isSome(page)) {
          const fetched = page.value;
          yield* chatStore.apply(workspaceId, fetched.changes);
          yield* members.afterApply(workspaceId, fetched.changes);
          yield* tasks.seen(workspaceId, fetched.changes);
          if (
            Option.isNone(before) &&
            Number.isFinite(oldestSent(fetched.changes))
          ) {
            yield* refreshCursors(conversation.id);
          }
          yield* backfills.record({
            conversation,
            next: fetched.next,
            cutoff:
              Option.isSome(fetched.next) &&
              pastCutoff(fetched.changes, cutoff),
            takeOver: false,
          });
        }
        if (Option.isNone(only)) {
          yield* jobs
            .enqueue({ _tag: "ChatHistoryStep", workspaceId })
            .pipe(Effect.ignoreLogged);
        }
        return true;
      }).pipe(
        Effect.withSpan("Backfill.historyStep"),
        Effect.annotateLogs({ workspaceId })
      );

    return Backfill.of({ step });
  })
);
