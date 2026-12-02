import { type ChatChange, conversationRefs } from "@avazal/chat/domain/changes";
import type { ChatProviderError } from "@avazal/chat/domain/errors";
import type { ChatSession } from "@avazal/chat/ports/chat-provider";
import type {
  ChangePage,
  ChatFollowUp,
} from "@avazal/chat/ports/chat-provider-types";
import { ChatAccounts } from "@avazal/chat/repositories/accounts/chat-accounts";
import { ChatDeletion } from "@avazal/chat/repositories/accounts/chat-deletion";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import { ExternalId } from "@avazal/schema/chat/ids";
import type {
  ProviderNotVisible,
  Transient,
} from "@avazal/schema/providers/errors";
import { Effect, Option } from "effect";
import { ChatJobs } from "../chat-jobs";
import { ProviderAccess, type SyncError } from "../connections/provider-access";
import { MemberResolve } from "../directory/member-resolve";
import { CanvasChanges } from "../surfaces/canvas-changes";
import { type SyncAccount, SyncStore, type SyncWorkspace } from "../sync-store";
import { taskSnapshots } from "../tasks/task-snapshots";
import { WorkspaceSync } from "../workspace-sync";

const RECONCILE_ALL_LIMIT = 50;

export const ingestFollowUps = Effect.gen(function* () {
  const store = yield* SyncStore;
  const chatStore = yield* ChatStore;
  const access = yield* ProviderAccess;
  const jobs = yield* ChatJobs;
  const members = yield* MemberResolve;
  const deletion = yield* ChatDeletion;
  const chatAccounts = yield* ChatAccounts;
  const workspaces = yield* WorkspaceSync;
  const tasks = yield* taskSnapshots;

  const canvasChanged = (
    workspace: SyncWorkspace,
    fileId: ExternalId,
    editorId: ExternalId | undefined
  ) =>
    Effect.flatMap(Effect.serviceOption(CanvasChanges), (canvases) =>
      Option.match(canvases, {
        onNone: () => Effect.void,
        onSome: ({ changed }) =>
          changed({
            workspaceId: workspace.id,
            organizationId: workspace.organizationId,
            fileId,
            editorId,
          }),
      })
    );

  const firstVisiblePage = (
    workspace: SyncWorkspace,
    accounts: readonly SyncAccount[],
    fetch: (
      session: ChatSession
    ) => Effect.Effect<ChangePage, ChatProviderError | ProviderNotVisible>
  ) =>
    Effect.gen(function* () {
      let unreachable = Option.none<Transient>();
      for (const account of accounts) {
        const page = yield* access.asAccount(workspace, account.id, fetch).pipe(
          Effect.catchTags({
            ProviderNotVisible: () => Effect.succeedNone,
            Transient: (error) => {
              unreachable = Option.some(error);
              return Effect.logWarning("chat follow-up fetch failed").pipe(
                Effect.annotateLogs({
                  accountId: account.id,
                  reason: error.reason,
                }),
                Effect.as(Option.none<ChangePage>())
              );
            },
          })
        );
        if (Option.isSome(page)) {
          return page;
        }
      }
      if (Option.isSome(unreachable)) {
        return yield* unreachable.value;
      }
      return Option.none<ChangePage>();
    });

  const firstSeeing = (
    workspace: SyncWorkspace,
    accounts: readonly SyncAccount[],
    fetch: (
      session: ChatSession
    ) => Effect.Effect<ChangePage, ChatProviderError | ProviderNotVisible>
  ) =>
    Effect.gen(function* () {
      const page = yield* firstVisiblePage(workspace, accounts, fetch);
      if (Option.isNone(page)) {
        return false;
      }
      yield* chatStore.apply(workspace.id, page.value.changes, {
        accounts,
        organizationId: workspace.organizationId,
      });
      yield* members.afterApply(workspace.id, page.value.changes);
      yield* tasks.seen(workspace.id, page.value.changes);
      return true;
    });

  const fetchConversation = (
    workspace: SyncWorkspace,
    accounts: readonly SyncAccount[],
    conversationId: string
  ) =>
    firstSeeing(workspace, accounts, (session) =>
      session.conversationInfo(ExternalId.make(conversationId))
    ).pipe(
      Effect.flatMap((seen) =>
        seen
          ? Effect.void
          : Effect.logWarning("no account can see conversation").pipe(
              Effect.annotateLogs({ conversationId })
            )
      )
    );

  const fetchUnknown = (
    workspace: SyncWorkspace,
    changes: readonly ChatChange[],
    accounts: readonly SyncAccount[],
    stage: boolean
  ) =>
    Effect.gen(function* () {
      const referenced = [
        ...new Set(
          changes
            .filter((change) => change._tag !== "ConversationUpserted")
            .flatMap(conversationRefs)
        ),
      ];
      const known = yield* store.knownConversations(workspace.id, referenced);
      const missing = referenced.filter((id) => !known.has(id));
      if (stage) {
        const pages = yield* Effect.forEach(missing, (id) =>
          firstVisiblePage(workspace, accounts, (session) =>
            session.conversationInfo(ExternalId.make(id))
          )
        );
        return {
          known,
          discovered: pages.flatMap((page) =>
            Option.isSome(page) ? page.value.changes : []
          ),
        };
      }
      yield* Effect.forEach(
        missing,
        (id) => fetchConversation(workspace, accounts, id),
        { discard: true }
      );
      return { known, discovered: [] };
    });

  const reconcileAll = (workspace: SyncWorkspace) =>
    Effect.gen(function* () {
      const provider = yield* access.provider(workspace.provider);
      if (provider.historyThrottled) {
        yield* Effect.logInfo(
          "chat reconcile-all skipped, history is throttled; the sweep catches up"
        );
        return;
      }
      const [first] = yield* store.activeAccounts(workspace.id);
      if (first === undefined) {
        return;
      }
      const conversations = yield* store.recentConversations(
        first.id,
        RECONCILE_ALL_LIMIT
      );
      yield* Effect.forEach(
        conversations,
        (conversation) =>
          jobs.enqueue({
            _tag: "ChatReconcile",
            workspaceId: workspace.id,
            conversationId: conversation.id,
          }),
        { discard: true }
      );
    });

  const followUp = (
    workspace: SyncWorkspace,
    accounts: readonly SyncAccount[],
    next: ChatFollowUp
  ): Effect.Effect<void, SyncError> => {
    switch (next._tag) {
      case "FetchConversation":
        return fetchConversation(workspace, accounts, next.conversationId);
      case "FetchRoster":
        return Effect.asVoid(
          firstSeeing(workspace, accounts, (session) =>
            session.conversationMembers(next.conversationId)
          )
        );
      case "FetchReplies":
        return jobs.enqueue({
          _tag: "ChatFetchReplies",
          workspaceId: workspace.id,
          conversationId: next.conversationId,
          rootId: next.rootId,
        });
      case "FetchReactions":
        return Effect.asVoid(
          firstSeeing(workspace, accounts, (session) =>
            session.reactions(next.conversationId, next.messageId)
          )
        );
      case "ReconcileAll":
        return reconcileAll(workspace);
      case "RevokeMembers":
        return Effect.flatMap(
          store.accountsForMembers(workspace.id, next.memberIds),
          (accountIds) =>
            Effect.forEach(accountIds, chatAccounts.requireReconnect, {
              discard: true,
            })
        );
      case "Uninstalled":
        return Effect.asVoid(deletion.deleteWorkspace(workspace.id));
      case "FetchFile":
        return firstSeeing(workspace, accounts, (session) =>
          session.fileInfo(next.fileId)
        ).pipe(
          Effect.zipRight(
            tasks.refresh(workspace, accounts, next.fileId, next.editorId)
          ),
          Effect.zipRight(canvasChanged(workspace, next.fileId, next.editorId)),
          Effect.asVoid
        );
      case "FetchUsergroups":
        return Effect.asVoid(
          firstSeeing(workspace, accounts, (session) =>
            session.listUsergroups()
          )
        );
      case "RefreshTeam":
        return Effect.forEach(
          accounts.slice(0, 1),
          (account) => workspaces.describe(workspace, account.id),
          { discard: true }
        );
      case "ReconcileConversation":
        return Effect.flatMap(
          store.conversationIdOf(workspace.id, next.conversationId),
          Option.match({
            onNone: () => Effect.void,
            onSome: (conversationId) =>
              jobs.enqueue({
                _tag: "ChatReconcile",
                workspaceId: workspace.id,
                conversationId,
              }),
          })
        );
      default:
        return next satisfies never;
    }
  };

  return { fetchUnknown, firstSeeing, followUp };
});
