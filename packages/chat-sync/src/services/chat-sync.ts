import type { ChatJob } from "@avazal/chat/domain/jobs";
import { ChatAccountsLive } from "@avazal/chat/repositories/accounts/chat-accounts";
import { ChatBotGrantsLive } from "@avazal/chat/repositories/accounts/chat-bot-grants";
import {
  ChatDeletion,
  ChatDeletionLive,
} from "@avazal/chat/repositories/accounts/chat-deletion";
import { ChatStoreLive } from "@avazal/chat/repositories/chat-store";
import { Clock, Context, Duration, Effect, Layer, Match, Option } from "effect";
import { Backfill, BackfillLive } from "./backfill/backfill";
import { BackfillStoreLive } from "./backfill/backfill-store";
import { SearchBackfill, SearchBackfillLive } from "./backfill/search-backfill";
import { SearchStoreLive } from "./backfill/search-store";
import { ChatAccountControlLive } from "./connections/account-control";
import { ChatTokensLive } from "./connections/chat-tokens";
import {
  ProviderAccessLive,
  type SyncError,
} from "./connections/provider-access";
import { makeWorkspaceBot } from "./connections/workspace-bot";
import { DirectoryStoreLive } from "./directory/directory-store";
import { DirectorySyncLive } from "./directory/directory-sync";
import { MemberResolve, MemberResolveLive } from "./directory/member-resolve";
import { PresencePoll, PresencePollLive } from "./directory/poll-presence";
import { ChatImportSettingsLive } from "./imports/import-settings";
import { ChatImportSettingsStoreLive } from "./imports/import-settings-store";
import { ChatIngest, ChatIngestLive } from "./ingest/ingest";
import { GapCheckLive } from "./reconcile/gap-check";
import { Reconcile, ReconcileLive } from "./reconcile/reconcile";
import { ReconcileStoreLive } from "./reconcile/reconcile-store";
import { Sweep, SweepLive } from "./reconcile/sweep";
import { SweepStoreLive } from "./reconcile/sweep-store";
import { SyncStoreLive } from "./sync-store";
import { taskSnapshots } from "./tasks/task-snapshots";
import { WorkspaceSync, WorkspaceSyncLive } from "./workspace-sync";

const HISTORY_JOB_STALE_AFTER = Duration.minutes(30);

const waitedFor = (queuedAt: number | undefined) =>
  Effect.map(Clock.currentTimeMillis, (now) =>
    queuedAt === undefined ? 0 : now - queuedAt
  );

const dropped = (waited: number, retryAfter: number) =>
  Effect.logInfo(
    "chat history job dropped, budget is too far out; the sweep reconciles later"
  ).pipe(Effect.annotateLogs({ waitedMs: waited, retryAfterMs: retryAfter }));

const dropWhenStale =
  (queuedAt: number | undefined) =>
  (job: Effect.Effect<void, SyncError>): Effect.Effect<void, SyncError> =>
    Effect.flatMap(waitedFor(queuedAt), (waited) =>
      waited > Duration.toMillis(HISTORY_JOB_STALE_AFTER)
        ? dropped(waited, 0)
        : Effect.catchTag(job, "RateLimited", (error) =>
            Effect.gen(function* () {
              const waitedNow = yield* waitedFor(queuedAt);
              const retryAfter = Duration.toMillis(error.retryAfter);
              if (
                waitedNow + retryAfter <=
                Duration.toMillis(HISTORY_JOB_STALE_AFTER)
              ) {
                return yield* Effect.fail(error);
              }
              yield* dropped(waitedNow, retryAfter);
            })
          )
    );

export interface ChatSyncShape {
  readonly handle: (job: ChatJob) => Effect.Effect<void, SyncError>;
}

export class ChatSync extends Context.Tag("@avazal/chat-sync/ChatSync")<
  ChatSync,
  ChatSyncShape
>() {}

const ChatSyncHandlerLive = Layer.effect(
  ChatSync,
  Effect.gen(function* () {
    const ingest = yield* ChatIngest;
    const workspaces = yield* WorkspaceSync;
    const backfill = yield* Backfill;
    const searchBackfill = yield* SearchBackfill;
    const reconcile = yield* Reconcile;
    const deletion = yield* ChatDeletion;
    const sweep = yield* Sweep;
    const presence = yield* PresencePoll;
    const members = yield* MemberResolve;
    const tasks = yield* taskSnapshots;
    const { inspect: inspectBot } = yield* makeWorkspaceBot;

    const handle = (job: ChatJob): Effect.Effect<void, SyncError> =>
      Match.valueTags(job, {
        ChatIngest: ({
          workspaceId,
          provider,
          deliveryId,
          sealedPayload,
          queuedAt,
        }) =>
          ingest.processSealed(
            workspaceId,
            provider,
            deliveryId,
            sealedPayload,
            queuedAt
          ),
        ChatFollowUps: ({ workspaceId, followUps }) =>
          ingest.followUps(workspaceId, followUps),
        ChatWorkspaceSync: ({ workspaceId, accountId, membersCursor }) =>
          workspaces.sync(workspaceId, {
            accountId: Option.fromNullable(accountId),
            membersCursor: Option.fromNullable(membersCursor),
          }),
        ChatBackfill: ({ workspaceId, conversationId }) =>
          searchBackfill.backfill(
            workspaceId,
            Option.fromNullable(conversationId)
          ),
        ChatHistoryStep: ({ workspaceId, conversationId }) =>
          Effect.asVoid(
            backfill.step(workspaceId, Option.fromNullable(conversationId))
          ),
        ChatFetchReplies: ({ workspaceId, conversationId, rootId, queuedAt }) =>
          ingest
            .fetchReplies(workspaceId, conversationId, rootId)
            .pipe(dropWhenStale(queuedAt)),
        ChatReconcile: ({ conversationId, queuedAt }) =>
          reconcile.reconcile(conversationId).pipe(dropWhenStale(queuedAt)),
        ChatSnapshotList: ({ workspaceId, fileId }) =>
          tasks.snapshot(workspaceId, fileId),
        ChatRefreshReads: ({ accountId, conversationIds }) =>
          reconcile.refreshReads(accountId, conversationIds),
        ChatSyncMemberships: ({ workspaceId, accountId }) =>
          workspaces.memberships(workspaceId, accountId),
        ChatPollPresence: ({ workspaceId }) => presence.poll(workspaceId),
        ChatSyncRosters: ({ workspaceId, offset, after }) =>
          workspaces.rosters(workspaceId, { offset, after }),
        ChatResolveMembers: ({ workspaceId, memberIds }) =>
          members.resolve(workspaceId, memberIds),
        ChatDelete: ({ target }) =>
          Effect.asVoid(
            target._tag === "Workspace"
              ? deletion.deleteWorkspace(target.workspaceId)
              : deletion.revokeAccount(target.accountId)
          ),
        ChatBotInspect: ({ authAccountId }) => inspectBot(authAccountId),
        ChatSweep: () => sweep.sweep(),
      }).pipe(
        Effect.withSpan("ChatSync.handle", { attributes: { job: job._tag } })
      );

    return ChatSync.of({ handle });
  })
);

const RepositoriesLive = Layer.mergeAll(
  ChatStoreLive,
  ChatBotGrantsLive,
  ChatAccountsLive,
  ChatDeletionLive,
  SyncStoreLive,
  BackfillStoreLive,
  SearchStoreLive,
  SweepStoreLive,
  ReconcileStoreLive,
  DirectoryStoreLive,
  ChatImportSettingsStoreLive
);

const ServicesLive = Layer.mergeAll(
  ChatIngestLive,
  BackfillLive,
  SearchBackfillLive,
  ReconcileLive,
  SweepLive,
  ChatAccountControlLive,
  ChatImportSettingsLive,
  PresencePollLive
).pipe(
  Layer.provideMerge(GapCheckLive),
  Layer.provideMerge(WorkspaceSyncLive.pipe(Layer.provide(DirectorySyncLive))),
  Layer.provideMerge(MemberResolveLive),
  Layer.provideMerge(ProviderAccessLive),
  Layer.provideMerge(ChatTokensLive),
  Layer.provideMerge(RepositoriesLive)
);

export const ChatSyncLive = ChatSyncHandlerLive.pipe(
  Layer.provideMerge(ServicesLive)
);
