import { ChatAccounts } from "@avazal/chat/chat-accounts";
import type { ChangePage } from "@avazal/chat/chat-provider";
import type { ChatProviderError } from "@avazal/chat/errors";
import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import { Array as Arr, Context, Effect, Layer, Option } from "effect";
import { ChatJobs } from "./chat-jobs";
import { DirectorySync } from "./directory-sync";
import { ProviderAccess, type SyncError } from "./provider-access";
import { type SyncAccount, SyncStore, type SyncWorkspace } from "./sync-store";

const READ_REFRESH_CHUNK = 50;

export interface WorkspaceSyncShape {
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
      access
        .asAccount(workspace, account.id, (_session, provider, token) =>
          provider.describeWorkspace(token)
        )
        .pipe(
          Effect.flatMap(
            Option.match({
              onNone: () => Effect.void,
              onSome: (description) =>
                Effect.zipRight(
                  accounts.upsertWorkspace({
                    organizationId: workspace.organizationId,
                    provider: workspace.provider,
                    externalId: description.externalId,
                    name: description.name,
                    domain: description.domain,
                    iconUrl: description.iconUrl,
                    ownAppId: description.ownAppId,
                    plan: null,
                    status: "live",
                  }),
                  access.apply(workspace.id, [
                    {
                      _tag: "OrgUpserted",
                      org: {
                        externalId: description.externalId,
                        name: description.name,
                        domain: description.domain,
                        iconUrl: description.iconUrl,
                        isHome: true,
                      },
                    },
                  ])
                ),
            })
          )
        );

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
        yield* jobs
          .enqueue({ _tag: "ChatBackfill", workspaceId })
          .pipe(Effect.ignoreLogged);
      }).pipe(
        Effect.withSpan("WorkspaceSync.sync"),
        Effect.annotateLogs({ workspaceId })
      );

    return WorkspaceSync.of({ sync });
  })
);
