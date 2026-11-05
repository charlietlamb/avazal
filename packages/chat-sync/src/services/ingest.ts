import { type ChatChange, conversationRefs } from "@avazal/chat/changes";
import { ChatAccounts } from "@avazal/chat/chat-accounts";
import { ChatDeletion } from "@avazal/chat/chat-deletion";
import type {
  ChangePage,
  ChatFollowUp,
  ChatSession,
  IngestRequest,
} from "@avazal/chat/chat-provider";
import { ChatStore } from "@avazal/chat/chat-store";
import type { ChatProviderError, InvalidSignature } from "@avazal/chat/errors";
import type { Transient } from "@avazal/google-sync/errors";
import {
  type ChatProviderId,
  type ChatWorkspaceId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { Context, Effect, Layer, Option } from "effect";
import { ingestPayloads } from "../repositories/ingest-payload";
import { CanvasChanges } from "./canvas-changes";
import { ChatJobs } from "./chat-jobs";
import { MemberResolve } from "./member-resolve";
import { ProviderAccess, type SyncError } from "./provider-access";
import { type SyncAccount, SyncStore, type SyncWorkspace } from "./sync-store";
import { WorkspaceSync } from "./workspace-sync";

export interface Received {
  readonly challenge: Option.Option<string>;
  readonly enqueued: number;
}

export interface ChatIngestShape {
  readonly fetchReplies: (
    workspaceId: ChatWorkspaceId,
    conversationId: ExternalId,
    rootId: ExternalId
  ) => Effect.Effect<void, SyncError>;
  readonly processSealed: (
    workspaceId: ChatWorkspaceId,
    provider: ChatProviderId,
    deliveryId: string,
    sealedPayload: string
  ) => Effect.Effect<void, SyncError>;
  readonly receive: (
    provider: ChatProviderId,
    request: IngestRequest,
    options: { readonly trusted: boolean }
  ) => Effect.Effect<Received, Transient | SyncError | InvalidSignature>;
  readonly verify: (
    provider: ChatProviderId,
    request: IngestRequest
  ) => Effect.Effect<void, InvalidSignature | SyncError>;
}

export class ChatIngest extends Context.Tag("@avazal/chat-sync/ChatIngest")<
  ChatIngest,
  ChatIngestShape
>() {}

const RECONCILE_ALL_LIMIT = 50;

const NOTHING_RECEIVED: Received = {
  challenge: Option.none(),
  enqueued: 0,
};

export const ChatIngestLive = Layer.effect(
  ChatIngest,
  Effect.gen(function* () {
    const store = yield* SyncStore;
    const chatStore = yield* ChatStore;
    const access = yield* ProviderAccess;
    const jobs = yield* ChatJobs;
    const members = yield* MemberResolve;
    const deletion = yield* ChatDeletion;
    const chatAccounts = yield* ChatAccounts;
    const payloads = yield* ingestPayloads;
    const workspaces = yield* WorkspaceSync;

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

    const decode = (provider: ChatProviderId, request: IngestRequest) =>
      Effect.flatMap(access.provider(provider), (chatProvider) =>
        chatProvider.decode(request).pipe(Effect.option)
      );

    const enqueueDelivery = (
      provider: ChatProviderId,
      workspaceExternalId: string,
      deliveryId: string,
      rawBody: string
    ) =>
      Effect.gen(function* () {
        const workspaceIds = yield* store.workspacesFor(
          provider,
          workspaceExternalId
        );
        const enqueued = yield* Effect.forEach(workspaceIds, (workspaceId) =>
          payloads.seal({ workspaceId, deliveryId }, rawBody).pipe(
            Effect.flatMap((sealedPayload) =>
              jobs.enqueue({
                _tag: "ChatIngest",
                workspaceId,
                provider,
                deliveryId,
                sealedPayload,
              })
            ),
            Effect.as(1),
            Effect.catchTag("IngestPayloadTooLarge", (error) =>
              Effect.logWarning(
                "chat delivery too large for the job queue, dropped"
              ).pipe(
                Effect.annotateLogs({ workspaceId, bytes: error.bytes }),
                Effect.as(0)
              )
            )
          )
        );
        return enqueued.reduce((total, count) => total + count, 0);
      }).pipe(
        Effect.onError(() =>
          store
            .forgetDelivery(provider, deliveryId)
            .pipe(
              Effect.zipRight(
                Effect.logWarning(
                  "chat delivery not enqueued, released for retry"
                )
              )
            )
        ),
        Effect.annotateLogs({ deliveryId })
      );

    const receive = (
      provider: ChatProviderId,
      request: IngestRequest,
      options: { readonly trusted: boolean }
    ) =>
      Effect.gen(function* () {
        if (!options.trusted) {
          yield* verify(provider, request);
        }
        const decoded = yield* decode(provider, request);
        if (Option.isNone(decoded)) {
          return NOTHING_RECEIVED;
        }
        const { challenge, deliveryId, workspaceExternalId } = decoded.value;
        if (challenge !== undefined) {
          return { challenge: Option.some(challenge), enqueued: 0 };
        }
        if (!(yield* store.recordDelivery(provider, deliveryId))) {
          yield* Effect.logInfo("chat delivery duplicate dropped");
          return NOTHING_RECEIVED;
        }
        const enqueued = yield* enqueueDelivery(
          provider,
          workspaceExternalId,
          deliveryId,
          request.rawBody
        );
        return { challenge: Option.none(), enqueued };
      }).pipe(Effect.withSpan("ChatIngest.receive"));

    const firstSeeing = (
      workspace: SyncWorkspace,
      accounts: readonly SyncAccount[],
      fetch: (
        session: ChatSession
      ) => Effect.Effect<ChangePage, ChatProviderError>
    ) =>
      Effect.gen(function* () {
        let unreachable = Option.none<Transient>();
        for (const account of accounts) {
          const page = yield* access
            .asAccount(workspace, account.id, fetch)
            .pipe(
              Effect.catchTag("Transient", (error) => {
                unreachable = Option.some(error);
                return Effect.logWarning("chat follow-up fetch failed").pipe(
                  Effect.annotateLogs({
                    accountId: account.id,
                    reason: error.reason,
                  }),
                  Effect.as(Option.none<ChangePage>())
                );
              })
            );
          if (Option.isSome(page)) {
            yield* chatStore.apply(workspace.id, page.value.changes);
            yield* members.afterApply(workspace.id, page.value.changes);
            return true;
          }
        }
        if (Option.isSome(unreachable)) {
          return yield* unreachable.value;
        }
        return false;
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
      accounts: readonly SyncAccount[]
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
        yield* Effect.forEach(
          referenced.filter((id) => !known.has(id)),
          (conversationId) =>
            fetchConversation(workspace, accounts, conversationId),
          { discard: true }
        );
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
        case "FetchReplies":
          return jobs.enqueue({
            _tag: "ChatFetchReplies",
            workspaceId: workspace.id,
            conversationId: next.conversationId,
            rootId: next.rootId,
          });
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
              canvasChanged(workspace, next.fileId, next.editorId)
            ),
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

    const process = (
      workspaceId: ChatWorkspaceId,
      provider: ChatProviderId,
      payload: string
    ) =>
      Effect.gen(function* () {
        const workspace = yield* store.workspace(workspaceId);
        if (Option.isNone(workspace)) {
          return;
        }
        const decoded = yield* decode(provider, {
          headers: {},
          rawBody: payload,
        });
        if (Option.isNone(decoded)) {
          return;
        }
        const { changes, followUps } = decoded.value;
        const accounts = yield* store.activeAccounts(workspaceId);
        yield* fetchUnknown(workspace.value, changes, accounts);
        yield* chatStore.apply(workspaceId, changes, { live: true });
        yield* members.afterApply(workspaceId, changes);
        yield* Effect.forEach(
          followUps,
          (next) => followUp(workspace.value, accounts, next),
          { discard: true }
        );
      });

    const verify = (provider: ChatProviderId, request: IngestRequest) =>
      Effect.flatMap(access.provider(provider), (chatProvider) =>
        chatProvider.verify(request)
      ).pipe(Effect.withSpan("ChatIngest.verify"));

    const processSealed = (
      workspaceId: ChatWorkspaceId,
      provider: ChatProviderId,
      deliveryId: string,
      sealedPayload: string
    ) =>
      payloads.open({ workspaceId, deliveryId }, sealedPayload).pipe(
        Effect.flatMap(
          Option.match({
            onNone: () =>
              Effect.logInfo("chat delivery for a destroyed scope dropped"),
            onSome: (payload) => process(workspaceId, provider, payload),
          })
        ),
        Effect.withSpan("ChatIngest.process"),
        Effect.annotateLogs({ workspaceId, deliveryId })
      );

    const fetchReplies = (
      workspaceId: ChatWorkspaceId,
      conversationId: ExternalId,
      rootId: ExternalId
    ) =>
      Effect.gen(function* () {
        const workspace = yield* store.workspace(workspaceId);
        if (
          Option.isNone(workspace) ||
          !(yield* store.importable(workspaceId, conversationId))
        ) {
          return;
        }
        const accounts = yield* store.activeAccounts(workspaceId);
        yield* firstSeeing(workspace.value, accounts, (session) =>
          session.replies(conversationId, rootId)
        );
      }).pipe(
        Effect.withSpan("ChatIngest.fetchReplies"),
        Effect.annotateLogs({ workspaceId })
      );

    return ChatIngest.of({ fetchReplies, processSealed, receive, verify });
  })
);
