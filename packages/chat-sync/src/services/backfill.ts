import type { ChatChange } from "@avazal/chat/changes";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat-ids";
import {
  Clock,
  Config,
  Context,
  Duration,
  Effect,
  Layer,
  Option,
} from "effect";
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

export const backfillDays = Config.integer("CHAT_BACKFILL_DAYS").pipe(
  Config.withDefault(90)
);

export const backfillCutoff = (
  retentionDays: number | null,
  defaultDays: number
) =>
  Effect.map(
    Clock.currentTimeMillis,
    (now) =>
      now - Duration.toMillis(Duration.days(retentionDays ?? defaultDays))
  );

export const pastCutoff = (changes: readonly ChatChange[], cutoff: number) =>
  oldestSent(changes) < cutoff;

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
    const jobs = yield* ChatJobs;
    const members = yield* MemberResolve;
    const defaultDays = yield* backfillDays;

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
        const cutoff = yield* backfillCutoff(
          workspace.value.retentionDays,
          defaultDays
        );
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
        yield* access.apply(workspaceId, fetched.changes);
        yield* members.afterApply(workspaceId, fetched.changes);
        yield* backfills.record({
          conversation,
          organizationId: workspace.value.organizationId,
          next: pastCutoff(fetched.changes, cutoff)
            ? Option.none()
            : fetched.next,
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
