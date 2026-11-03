import type { ChatChange } from "@avazal/chat/changes";
import { ChatStore } from "@avazal/chat/chat-store";
import {
  ALL_HISTORY_STORED_DAYS,
  DEFAULT_HISTORY_DAYS,
} from "@avazal/schema/chat";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat-ids";
import { Clock, Context, Duration, Effect, Layer, Option } from "effect";
import { BackfillStore } from "./backfill-store";
import { ChatJobs } from "./chat-jobs";
import { MemberResolve } from "./member-resolve";
import { ProviderAccess, type SyncError } from "./provider-access";
import { SyncStore } from "./sync-store";

export const NEWEST_PAGE = 100;

const oldestSent = (changes: readonly ChatChange[]) =>
  changes.reduce<number>(
    (oldest, change) =>
      change._tag === "MessageUpserted"
        ? Math.min(oldest, change.message.sentAt.getTime())
        : oldest,
    Number.POSITIVE_INFINITY
  );

export interface HistoryLimits {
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
            Effect.catchTag("Transient", (error) =>
              Effect.logWarning("chat backfill page skipped").pipe(
                Effect.annotateLogs({ reason: error.reason }),
                Effect.as(
                  Option.some({ changes: [], next: Option.none<string>() })
                )
              )
            )
          );
        const fetched = Option.getOrElse(page, () => ({
          changes: [],
          next: Option.none<string>(),
        }));
        yield* chatStore.apply(workspaceId, fetched.changes);
        yield* members.afterApply(workspaceId, fetched.changes);
        yield* backfills.record({
          conversation,
          organizationId: workspace.value.organizationId,
          next: fetched.next,
          cutoff:
            Option.isSome(fetched.next) && pastCutoff(fetched.changes, cutoff),
          takeOver: false,
        });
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
