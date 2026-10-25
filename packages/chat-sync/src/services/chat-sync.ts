import { ChatAccountsLive } from "@avazal/chat/chat-accounts";
import { ChatDeletion, ChatDeletionLive } from "@avazal/chat/chat-deletion";
import { ChatStoreLive } from "@avazal/chat/chat-store";
import type { ChatJob } from "@avazal/chat/jobs";
import { Context, Effect, Layer, Match, Option } from "effect";
import { ChatAccountControlLive } from "./account-control";
import { Backfill, BackfillLive } from "./backfill";
import { BackfillStoreLive } from "./backfill-store";
import { ChatTokensLive } from "./chat-tokens";
import { DirectorySyncLive } from "./directory-sync";
import { ChatIngest, ChatIngestLive } from "./ingest";
import { MemberResolve, MemberResolveLive } from "./member-resolve";
import { PresencePoll, PresencePollLive } from "./poll-presence";
import { ProviderAccessLive, type SyncError } from "./provider-access";
import { Reconcile, ReconcileLive } from "./reconcile";
import { SearchBackfill, SearchBackfillLive } from "./search-backfill";
import { SearchStoreLive } from "./search-store";
import { Sweep, SweepLive } from "./sweep";
import { SyncStoreLive } from "./sync-store";
import { WorkspaceSync, WorkspaceSyncLive } from "./workspace-sync";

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

    const handle = (job: ChatJob): Effect.Effect<void, SyncError> =>
      Match.valueTags(job, {
        ChatIngest: ({ workspaceId, provider, deliveryId, sealedPayload }) =>
          ingest.processSealed(
            workspaceId,
            provider,
            deliveryId,
            sealedPayload
          ),
        ChatWorkspaceSync: ({ workspaceId }) => workspaces.sync(workspaceId),
        ChatBackfill: ({ workspaceId, conversationId }) =>
          searchBackfill.backfill(
            workspaceId,
            Option.fromNullable(conversationId)
          ),
        ChatHistoryStep: ({ workspaceId, conversationId }) =>
          Effect.asVoid(
            backfill.step(workspaceId, Option.fromNullable(conversationId))
          ),
        ChatFetchReplies: ({ workspaceId, conversationId, rootId }) =>
          ingest.fetchReplies(workspaceId, conversationId, rootId),
        ChatReconcile: ({ conversationId }) =>
          reconcile.reconcile(conversationId),
        ChatRefreshReads: ({ accountId, conversationIds }) =>
          reconcile.refreshReads(accountId, conversationIds),
        ChatPollPresence: ({ workspaceId }) => presence.poll(workspaceId),
        ChatSyncRosters: ({ workspaceId }) => workspaces.rosters(workspaceId),
        ChatResolveMembers: ({ workspaceId, memberIds }) =>
          members.resolve(workspaceId, memberIds),
        ChatDelete: ({ target }) =>
          Effect.asVoid(
            target._tag === "Workspace"
              ? deletion.deleteWorkspace(target.workspaceId)
              : deletion.revokeAccount(target.accountId)
          ),
        ChatSweep: () => sweep.sweep(),
      }).pipe(
        Effect.withSpan("ChatSync.handle", { attributes: { job: job._tag } })
      );

    return ChatSync.of({ handle });
  })
);

const RepositoriesLive = Layer.mergeAll(
  ChatStoreLive,
  ChatAccountsLive,
  ChatDeletionLive,
  SyncStoreLive,
  BackfillStoreLive,
  SearchStoreLive
);

const ServicesLive = Layer.mergeAll(
  ChatIngestLive,
  WorkspaceSyncLive.pipe(Layer.provide(DirectorySyncLive)),
  BackfillLive,
  SearchBackfillLive,
  ReconcileLive,
  SweepLive,
  ChatAccountControlLive,
  PresencePollLive
).pipe(
  Layer.provideMerge(MemberResolveLive),
  Layer.provideMerge(ProviderAccessLive),
  Layer.provideMerge(ChatTokensLive),
  Layer.provideMerge(RepositoriesLive)
);

export const ChatSyncLive = ChatSyncHandlerLive.pipe(
  Layer.provideMerge(ServicesLive)
);
