import { ChatStore } from "@avazal/chat/repositories/chat-store";
import { dueForPoll } from "@avazal/chat/repositories/members/presence";
import { RateBudgets } from "@avazal/chat/repositories/rate-budgets";
import { Database } from "@avazal/db/client";
import { tracedQuery } from "@avazal/db-client/traced-query";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { Clock, Context, Duration, Effect, Layer, Option } from "effect";
import { ChatJobs } from "../chat-jobs";
import { ProviderAccess, type SyncError } from "../connections/provider-access";
import { refreshDnd } from "../reconcile/dnd-refresh";
import { SyncStore, type SyncWorkspace } from "../sync-store";

const POLL_SLOT = Duration.seconds(20);
const PER_SLOT = 8;
const POLL_BUCKET = "presence-poll";

export interface PresencePollShape {
  readonly poll: (
    workspaceId: ChatWorkspaceId
  ) => Effect.Effect<void, SyncError>;
  readonly request: (
    workspaceIds: readonly ChatWorkspaceId[]
  ) => Effect.Effect<void>;
}

export class PresencePoll extends Context.Tag("@avazal/chat-sync/PresencePoll")<
  PresencePoll,
  PresencePollShape
>() {}

export const PresencePollLive = Layer.effect(
  PresencePoll,
  Effect.gen(function* () {
    const db = yield* Database;
    const store = yield* SyncStore;
    const access = yield* ProviderAccess;
    const chatStore = yield* ChatStore;
    const jobs = yield* ChatJobs;
    const budgets = yield* RateBudgets;

    const requestOne = (workspaceId: ChatWorkspaceId) =>
      Effect.gen(function* () {
        const workspace = yield* store.workspace(workspaceId);
        if (Option.isNone(workspace)) {
          return;
        }
        yield* budgets.reserve(
          {
            provider: workspace.value.provider,
            workspaceExternalId: workspace.value.externalId,
            bucket: POLL_BUCKET,
          },
          POLL_SLOT,
          Duration.zero
        );
        yield* jobs.enqueue({ _tag: "ChatPollPresence", workspaceId });
      }).pipe(
        Effect.catchTags({
          RateLimited: () => Effect.void,
          Transient: (error) =>
            Effect.logWarning("presence poll not enqueued").pipe(
              Effect.annotateLogs({ reason: error.reason })
            ),
        }),
        Effect.annotateLogs({ workspaceId })
      );

    const request = (workspaceIds: readonly ChatWorkspaceId[]) =>
      Effect.forEach(workspaceIds, requestOne, { discard: true }).pipe(
        Effect.withSpan("PresencePoll.request")
      );

    const pollWatched = (workspace: SyncWorkspace) =>
      Effect.gen(function* () {
        const workspaceId = workspace.id;
        const [account] = yield* store.activeAccounts(workspaceId);
        if (account === undefined) {
          return;
        }
        const now = new Date(yield* Clock.currentTimeMillis);
        const due = yield* tracedQuery("PresencePoll")("due")(() =>
          dueForPoll(db, workspaceId, now, PER_SLOT)
        );
        if (due.length === 0) {
          return;
        }
        const page = yield* access.asAccount(workspace, account.id, (session) =>
          session.presence(due)
        );
        yield* Option.match(page, {
          onNone: () => Effect.void,
          onSome: ({ changes }) => chatStore.apply(workspaceId, changes),
        });
        yield* Effect.logInfo("presence polled").pipe(
          Effect.annotateLogs({ members: due.length })
        );
      }).pipe(
        Effect.catchTags({
          RateLimited: () =>
            Effect.logInfo("presence poll skipped, rate limited"),
          Transient: (error) =>
            Effect.logWarning("presence poll skipped").pipe(
              Effect.annotateLogs({ reason: error.reason })
            ),
        })
      );

    const poll = (workspaceId: ChatWorkspaceId) =>
      Effect.gen(function* () {
        const workspace = yield* store.workspace(workspaceId);
        if (Option.isNone(workspace)) {
          return;
        }
        yield* refreshDnd(db, access, chatStore, workspace.value);
        yield* pollWatched(workspace.value);
      }).pipe(
        Effect.withSpan("PresencePoll.poll"),
        Effect.annotateLogs({ workspaceId })
      );

    return PresencePoll.of({ poll, request });
  })
);
