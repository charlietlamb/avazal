import type { ChangePage } from "@avazal/chat/ports/chat-provider-types";
import { ChatAccounts } from "@avazal/chat/repositories/accounts/chat-accounts";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import type { ChatAccountId, ChatWorkspaceId } from "@avazal/schema/chat/ids";
import {
  Array as Arr,
  Clock,
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  Ref,
  Stream,
} from "effect";
import { changePages } from "../domain/change-pages";
import { drainUntil } from "../domain/drain-until";
import { listedFor, unlistedMemberships } from "../domain/unlisted-memberships";
import { ChatJobs } from "./chat-jobs";
import { ProviderAccess, type SyncError } from "./connections/provider-access";
import { DirectorySync, type RosterStart } from "./directory/directory-sync";
import { type SyncAccount, SyncStore, type SyncWorkspace } from "./sync-store";

const READ_REFRESH_CHUNK = 50;
export const MEMBERS_SLICE = Duration.minutes(4);

export interface WorkspaceSyncRequest {
  readonly accountId: Option.Option<ChatAccountId>;
  readonly membersCursor: Option.Option<string>;
}

export interface WorkspaceSyncShape {
  readonly describe: (
    workspace: SyncWorkspace,
    accountId: ChatAccountId
  ) => Effect.Effect<void, SyncError>;
  readonly memberships: (
    workspaceId: ChatWorkspaceId,
    accountId: ChatAccountId
  ) => Effect.Effect<void, SyncError>;
  readonly rosters: (
    workspaceId: ChatWorkspaceId,
    start: RosterStart
  ) => Effect.Effect<void, SyncError>;
  readonly sync: (
    workspaceId: ChatWorkspaceId,
    request: WorkspaceSyncRequest
  ) => Effect.Effect<void, SyncError>;
}

export class WorkspaceSync extends Context.Tag(
  "@avazal/chat-sync/WorkspaceSync"
)<WorkspaceSync, WorkspaceSyncShape>() {}

const targetsOf = (
  active: readonly SyncAccount[],
  only: Option.Option<ChatAccountId>
) =>
  Option.match(only, {
    onNone: () => active,
    onSome: (accountId) => active.filter((account) => account.id === accountId),
  });

export const WorkspaceSyncLive = Layer.effect(
  WorkspaceSync,
  Effect.gen(function* () {
    const store = yield* SyncStore;
    const access = yield* ProviderAccess;
    const chatStore = yield* ChatStore;
    const accounts = yield* ChatAccounts;
    const jobs = yield* ChatJobs;
    const directory = yield* DirectorySync;

    const describe = (workspace: SyncWorkspace, accountId: ChatAccountId) =>
      Effect.gen(function* () {
        const description = yield* access.asAccount(
          workspace,
          accountId,
          (_session, provider, token) => provider.describeWorkspace(token)
        );
        if (Option.isNone(description)) {
          return;
        }
        const { externalId, name, domain, iconUrl, ownAppId } =
          description.value;
        yield* accounts.upsertWorkspace({
          organizationId: workspace.organizationId,
          provider: workspace.provider,
          externalId,
          name,
          domain,
          iconUrl,
          ownAppId,
          plan: null,
          status: "live",
        });
        yield* chatStore.apply(workspace.id, [
          {
            _tag: "OrgUpserted",
            org: { externalId, name, domain, iconUrl, isHome: true },
          },
        ]);
      }).pipe(
        Effect.withSpan("WorkspaceSync.describe"),
        Effect.annotateLogs({ workspaceId: workspace.id })
      );

    const directoryPass = (
      workspace: SyncWorkspace,
      account: SyncAccount,
      membersCursor: Option.Option<string>
    ) =>
      Effect.gen(function* () {
        const deadline =
          (yield* Clock.currentTimeMillis) + Duration.toMillis(MEMBERS_SLICE);
        const paused = yield* access.asAccount(
          workspace,
          account.id,
          (session) =>
            Effect.gen(function* () {
              const apply = (page: ChangePage) =>
                chatStore.apply(workspace.id, page.changes);
              const pausedAt = yield* drainUntil(
                session.listMembers,
                apply,
                membersCursor,
                deadline
              );
              if (Option.isSome(pausedAt)) {
                return pausedAt;
              }
              yield* Effect.flatMap(session.listEmoji(), apply);
              return Option.none<string>();
            })
        );
        return Option.flatten(paused);
      });

    const syncConversations = (
      workspace: SyncWorkspace,
      account: SyncAccount
    ) =>
      Effect.gen(function* () {
        const at = new Date(yield* Clock.currentTimeMillis);
        const joined = yield* store.joinedConversations(account.id);
        const listed = yield* Ref.make<readonly string[]>([]);
        const completed = yield* access.asAccount(
          workspace,
          account.id,
          (session) =>
            changePages(session.listConversations).pipe(
              Stream.runForEach((page) =>
                Effect.zipRight(
                  Ref.update(listed, (ids) => [
                    ...ids,
                    ...listedFor(page.changes, account.memberId),
                  ]),
                  chatStore.apply(workspace.id, page.changes)
                )
              )
            )
        );
        if (Option.isNone(completed)) {
          return;
        }
        const left = unlistedMemberships({
          at,
          joined,
          listed: new Set(yield* Ref.get(listed)),
          memberId: account.memberId,
        });
        if (left.length > 0) {
          yield* chatStore.apply(workspace.id, left);
          yield* Effect.logInfo(
            "chat memberships the provider no longer lists left"
          ).pipe(
            Effect.annotateLogs({ accountId: account.id, left: left.length })
          );
        }
      });

    const memberships = (
      workspaceId: ChatWorkspaceId,
      accountId: ChatAccountId
    ) =>
      Effect.gen(function* () {
        const workspace = yield* store.workspace(workspaceId);
        const account = (yield* store.activeAccounts(workspaceId)).find(
          (candidate) => candidate.id === accountId
        );
        if (Option.isNone(workspace) || account === undefined) {
          return;
        }
        yield* syncConversations(workspace.value, account);
      }).pipe(
        Effect.withSpan("WorkspaceSync.memberships"),
        Effect.annotateLogs({ workspaceId, accountId })
      );

    const refreshReads = (account: SyncAccount) =>
      Effect.gen(function* () {
        const conversations = yield* store.messagedConversations(account.id);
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

    const syncDnd = (workspace: SyncWorkspace, account: SyncAccount) =>
      access
        .asAccount(
          workspace,
          account.id,
          (session) => session.ownDnd?.(account.memberId) ?? Effect.succeed([])
        )
        .pipe(
          Effect.flatMap(
            Option.match({
              onNone: () => Effect.void,
              onSome: (changes) => chatStore.apply(workspace.id, changes),
            })
          ),
          Effect.ignoreLogged
        );

    const syncAccount = (workspace: SyncWorkspace, account: SyncAccount) =>
      syncDnd(workspace, account).pipe(
        Effect.zipRight(syncConversations(workspace, account)),
        Effect.zipRight(refreshReads(account).pipe(Effect.ignoreLogged))
      );

    const pause = (
      workspace: SyncWorkspace,
      request: WorkspaceSyncRequest,
      membersCursor: string
    ) =>
      Effect.gen(function* () {
        yield* jobs.enqueue({
          _tag: "ChatWorkspaceSync",
          workspaceId: workspace.id,
          ...Option.match(request.accountId, {
            onNone: () => ({}),
            onSome: (accountId) => ({ accountId }),
          }),
          membersCursor,
        });
        yield* Effect.logInfo("chat member listing paused, continuing later");
      });

    const sync = (
      workspaceId: ChatWorkspaceId,
      request: WorkspaceSyncRequest
    ) =>
      Effect.gen(function* () {
        const found = yield* store.workspace(workspaceId);
        if (Option.isNone(found)) {
          return;
        }
        const workspace = found.value;
        const targets = targetsOf(
          yield* store.activeAccounts(workspaceId),
          request.accountId
        );
        const [lead] = targets;
        if (lead === undefined) {
          return;
        }
        const wholeWorkspace =
          Option.isNone(request.accountId) ||
          Option.isSome(request.membersCursor) ||
          workspace.status === "connecting";
        if (Option.isNone(request.membersCursor)) {
          yield* describe(workspace, lead.id);
        }
        if (wholeWorkspace) {
          const pausedAt = yield* directoryPass(
            workspace,
            lead,
            request.membersCursor
          );
          if (Option.isSome(pausedAt)) {
            return yield* pause(workspace, request, pausedAt.value);
          }
        }
        yield* Effect.forEach(
          targets,
          (account, index) =>
            syncAccount(workspace, account).pipe(
              Effect.zipRight(
                wholeWorkspace && index === 0
                  ? directory.sync(workspace, account)
                  : Effect.void
              )
            ),
          { discard: true }
        );
        yield* Effect.forEach(
          [
            { _tag: "ChatBackfill", workspaceId },
            ...(wholeWorkspace
              ? [{ _tag: "ChatSyncRosters", workspaceId } as const]
              : []),
          ] as const,
          (job) => jobs.enqueue(job).pipe(Effect.ignoreLogged),
          { discard: true }
        );
      }).pipe(
        Effect.withSpan("WorkspaceSync.sync"),
        Effect.annotateLogs({ workspaceId })
      );

    const rosters = (workspaceId: ChatWorkspaceId, start: RosterStart) =>
      Effect.gen(function* () {
        const workspace = yield* store.workspace(workspaceId);
        if (Option.isNone(workspace)) {
          return;
        }
        const next = yield* directory.rosters(
          workspace.value,
          yield* store.activeAccounts(workspaceId),
          start
        );
        yield* Option.match(next, {
          onNone: () => Effect.void,
          onSome: (after) =>
            jobs.enqueue({ _tag: "ChatSyncRosters", workspaceId, after }),
        });
      }).pipe(
        Effect.withSpan("WorkspaceSync.rosters"),
        Effect.annotateLogs({ workspaceId, ...start })
      );

    return WorkspaceSync.of({ describe, memberships, rosters, sync });
  })
);
