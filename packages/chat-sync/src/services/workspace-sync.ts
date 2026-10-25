import { ChatAccounts } from "@avazal/chat/chat-accounts";
import type { ChangePage } from "@avazal/chat/chat-provider";
import type { ChatProviderError } from "@avazal/chat/errors";
import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import { Array as Arr, Context, Effect, Layer, Option } from "effect";
import { ChatJobs } from "./chat-jobs";
import { DirectorySync } from "./directory-sync";
import { ProviderAccess, type SyncError } from "./provider-access";
import { type SyncAccount, SyncStore, type SyncWorkspace } from "./sync-store";
import { describeWorkspace } from "./workspace-describe";

const READ_REFRESH_CHUNK = 50;

export interface WorkspaceSyncShape {
  readonly rosters: (
    workspaceId: ChatWorkspaceId
  ) => Effect.Effect<void, SyncError>;
  readonly sync: (
    workspaceId: ChatWorkspaceId
  ) => Effect.Effect<void, SyncError>;
}

export class WorkspaceSync extends Context.Tag(
  "@avazal/chat-sync/WorkspaceSync"
)<WorkspaceSync, WorkspaceSyncShape>() {}

const drain = (
  fetch: (
    cursor: Option.Option<string>
  ) => Effect.Effect<ChangePage, ChatProviderError>,
  apply: (page: ChangePage) => Effect.Effect<void>
) => {
  const step = (
    cursor: Option.Option<string>
  ): Effect.Effect<void, ChatProviderError> =>
    fetch(cursor).pipe(
      Effect.tap(apply),
      Effect.flatMap((page) =>
        Option.match(page.next, {
          onNone: () => Effect.void,
          onSome: (next) => step(Option.some(next)),
        })
      )
    );
  return step(Option.none());
};

export const WorkspaceSyncLive = Layer.effect(
  WorkspaceSync,
  Effect.gen(function* () {
    const store = yield* SyncStore;
    const access = yield* ProviderAccess;
    const accounts = yield* ChatAccounts;
    const jobs = yield* ChatJobs;
    const directory = yield* DirectorySync;

    const describe = (workspace: SyncWorkspace, account: SyncAccount) =>
      describeWorkspace(access, accounts, workspace, account.id);

    const syncAccount = (
      workspace: SyncWorkspace,
      account: SyncAccount,
      first: boolean
    ) =>
      access
        .asAccount(workspace, account.id, (session) =>
          Effect.gen(function* () {
            const apply = (page: ChangePage) =>
              access.apply(workspace.id, page.changes);
            if (first) {
              yield* drain(session.listMembers, apply);
              yield* Effect.flatMap(session.listEmoji(), apply);
            }
            yield* drain(session.listConversations, apply);
          })
        )
        .pipe(
          Effect.zipRight(
            first ? directory.sync(workspace, account) : Effect.void
          )
        );

    const refreshReads = (account: SyncAccount) =>
      Effect.gen(function* () {
        const conversations = yield* store.accountConversations(account.id);
        yield* Effect.forEach(
          Arr.chunksOf(conversations, READ_REFRESH_CHUNK),
          (chunk) =>
            jobs.enqueue({
              _tag: "ChatRefreshReads",
              accountId: account.id,
              conversationIds: chunk.map((conversation) => conversation.id),
            }),
          { discard: true }
        );
      });

    const sync = (workspaceId: ChatWorkspaceId) =>
      Effect.gen(function* () {
        const workspace = yield* store.workspace(workspaceId);
        if (Option.isNone(workspace)) {
          return;
        }
        const active = yield* store.activeAccounts(workspaceId);
        const [first] = active;
        if (first === undefined) {
          return;
        }
        yield* describe(workspace.value, first);
        yield* Effect.forEach(
          active,
          (account, index) =>
            syncAccount(workspace.value, account, index === 0).pipe(
              Effect.zipRight(refreshReads(account).pipe(Effect.ignoreLogged))
            ),
          { discard: true }
        );
        yield* Effect.forEach(
          [
            { _tag: "ChatBackfill", workspaceId },
            { _tag: "ChatSyncRosters", workspaceId },
          ] as const,
          (job) => jobs.enqueue(job).pipe(Effect.ignoreLogged),
          { discard: true }
        );
      }).pipe(
        Effect.withSpan("WorkspaceSync.sync"),
        Effect.annotateLogs({ workspaceId })
      );

    const rosters = (workspaceId: ChatWorkspaceId) =>
      Effect.gen(function* () {
        const workspace = yield* store.workspace(workspaceId);
        if (Option.isNone(workspace)) {
          return;
        }
        yield* directory.rosters(
          workspace.value,
          yield* store.activeAccounts(workspaceId)
        );
      }).pipe(
        Effect.withSpan("WorkspaceSync.rosters"),
        Effect.annotateLogs({ workspaceId })
      );

    return WorkspaceSync.of({ rosters, sync });
  })
);
