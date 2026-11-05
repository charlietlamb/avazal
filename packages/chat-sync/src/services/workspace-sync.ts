import { ChatAccounts } from "@avazal/chat/chat-accounts";
import type { ChangePage } from "@avazal/chat/chat-provider";
import { ChatStore } from "@avazal/chat/chat-store";
import type { ChatProviderError } from "@avazal/chat/errors";
import type { ChatAccountId, ChatWorkspaceId } from "@avazal/schema/chat-ids";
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
import { listedFor, unlistedMemberships } from "../domain/unlisted-memberships";
import { ChatJobs } from "./chat-jobs";
import { DirectorySync } from "./directory-sync";
import { ProviderAccess, type SyncError } from "./provider-access";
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
    offset: number
  ) => Effect.Effect<void, SyncError>;
  readonly sync: (
    workspaceId: ChatWorkspaceId,
    request: WorkspaceSyncRequest
  ) => Effect.Effect<void, SyncError>;
}

export class WorkspaceSync extends Context.Tag(
  "@avazal/chat-sync/WorkspaceSync"
)<WorkspaceSync, WorkspaceSyncShape>() {}

export const drainUntil = (
  fetch: (
    cursor: Option.Option<string>
  ) => Effect.Effect<ChangePage, ChatProviderError>,
  apply: (page: ChangePage) => Effect.Effect<void>,
  from: Option.Option<string>,
  deadlineMillis: number
) => {
  const step = (
    cursor: Option.Option<string>,
    progressed: boolean
  ): Effect.Effect<Option.Option<string>, ChatProviderError> =>
    fetch(cursor).pipe(
      Effect.flatMap((page) =>
        Effect.zipRight(
          apply(page),
          Option.match(page.next, {
            onNone: () => Effect.succeedNone,
            onSome: (next) =>
              Effect.flatMap(Clock.currentTimeMillis, (now) =>
                now >= deadlineMillis
                  ? Effect.succeedSome(next)
                  : step(Option.some(next), true)
              ),
          })
        )
      ),
      Effect.catchTag("RateLimited", (error) =>
        progressed ? Effect.succeed(cursor) : Effect.fail(error)
      )
    );
  return step(from, false);
};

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
        yield* access.asAccount(workspace, account.id, (session) =>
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

    const syncAccount = (workspace: SyncWorkspace, account: SyncAccount) =>
      syncConversations(workspace, account).pipe(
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

    const rosters = (workspaceId: ChatWorkspaceId, offset: number) =>
      Effect.gen(function* () {
        const workspace = yield* store.workspace(workspaceId);
        if (Option.isNone(workspace)) {
          return;
        }
        const next = yield* directory.rosters(
          workspace.value,
          yield* store.activeAccounts(workspaceId),
          offset
        );
        yield* Option.match(next, {
          onNone: () => Effect.void,
          onSome: (nextOffset) =>
            jobs.enqueue({
              _tag: "ChatSyncRosters",
              workspaceId,
              offset: nextOffset,
            }),
        });
      }).pipe(
        Effect.withSpan("WorkspaceSync.rosters"),
        Effect.annotateLogs({ workspaceId, offset })
      );

    return WorkspaceSync.of({ describe, memberships, rosters, sync });
  })
);
