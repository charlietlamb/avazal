import { type ChatChange, conversationRefs } from "@avazal/chat/changes";
import { ChatAccounts } from "@avazal/chat/chat-accounts";
import { ChatDeletion } from "@avazal/chat/chat-deletion";
import type {
  ChangePage,
  ChatFollowUp,
  ChatProviderShape,
  ChatSession,
  IngestRequest,
} from "@avazal/chat/chat-provider";
import type { ChatProviderError, InvalidSignature } from "@avazal/chat/errors";
import type { Transient } from "@avazal/google-sync/errors";
import {
  type ChatProviderId,
  type ChatWorkspaceId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { Context, Effect, Layer, Option } from "effect";
import { ingestPayloads } from "../repositories/ingest-payload";
import { ChatJobs } from "./chat-jobs";
import { MemberResolve } from "./member-resolve";
import { ProviderAccess, type SyncError } from "./provider-access";
import { type SyncAccount, SyncStore, type SyncWorkspace } from "./sync-store";
import { describeWorkspace } from "./workspace-describe";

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
  readonly process: (
    workspaceId: ChatWorkspaceId,
    provider: ChatProviderId,
    payload: unknown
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

const RECONCILE_ALL_LIMIT = 200;

export const ChatIngestLive = Layer.effect(
  ChatIngest,
  Effect.gen(function* () {
    const store = yield* SyncStore;
    const access = yield* ProviderAccess;
    const jobs = yield* ChatJobs;
    const members = yield* MemberResolve;
    const deletion = yield* ChatDeletion;
    const chatAccounts = yield* ChatAccounts;
    const payloads = yield* ingestPayloads;

    const receive = (
      provider: ChatProviderId,
      request: IngestRequest,
      options: { readonly trusted: boolean }
    ) =>
      Effect.gen(function* () {
        const chatProvider = yield* access.provider(provider);
        if (!options.trusted) {
          yield* chatProvider.verify(request);
        }
        const decoded = yield* chatProvider
          .decode(request)
          .pipe(Effect.orElseSucceed(() => undefined));
        if (decoded === undefined) {
          return { challenge: Option.none(), enqueued: 0 };
        }
        if (decoded.challenge !== undefined) {
          return { challenge: Option.some(decoded.challenge), enqueued: 0 };
        }
        const fresh = yield* store.recordDelivery(provider, decoded.deliveryId);
        if (!fresh) {
          yield* Effect.logInfo("chat delivery duplicate dropped");
          return { challenge: Option.none(), enqueued: 0 };
        }
        const workspaceIds = yield* store.workspacesFor(
          provider,
          decoded.workspaceExternalId
        );
        const { deliveryId } = decoded;
        const enqueued = yield* Effect.forEach(workspaceIds, (workspaceId) =>
          payloads.seal({ workspaceId, deliveryId }, request.rawBody).pipe(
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
                Effect.annotateLogs({
                  workspaceId,
                  deliveryId,
                  bytes: error.bytes,
                }),
                Effect.as(0)
              )
            )
          )
        );
        return {
          challenge: Option.none(),
          enqueued: enqueued.reduce((total, count) => total + count, 0),
        };
      }).pipe(Effect.withSpan("ChatIngest.receive"));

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
        const missing = referenced.filter((id) => !known.has(id));
        yield* Effect.forEach(
          missing,
          (conversationId) =>
            fetchConversation(workspace, accounts, conversationId),
          { discard: true }
        );
      });

    const fetchConversation = (
      workspace: SyncWorkspace,
      accounts: readonly SyncAccount[],
      conversationId: string
    ): Effect.Effect<void, SyncError> => {
      const [account, ...rest] = accounts;
      if (account === undefined) {
        return Effect.logWarning("no account can see conversation").pipe(
          Effect.annotateLogs({ conversationId })
        );
      }
      return access
        .asAccount(workspace, account.id, (session) =>
          session.conversationInfo(ExternalId.make(conversationId))
        )
        .pipe(
          Effect.flatMap(
            Option.match({
              onNone: () => fetchConversation(workspace, rest, conversationId),
              onSome: (page) => access.apply(workspace.id, page.changes),
            })
          ),
          Effect.catchTag("Transient", () =>
            fetchConversation(workspace, rest, conversationId)
          )
        );
    };

    const fetchReplies = (
      workspace: SyncWorkspace,
      accounts: readonly SyncAccount[],
      conversationId: ExternalId,
      rootId: ExternalId
    ): Effect.Effect<void, SyncError> => {
      const [account, ...rest] = accounts;
      if (account === undefined) {
        return Effect.void;
      }
      return access
        .asAccount(workspace, account.id, (session) =>
          session.replies(conversationId, rootId)
        )
        .pipe(
          Effect.flatMap(
            Option.match({
              onNone: () =>
                fetchReplies(workspace, rest, conversationId, rootId),
              onSome: (page) =>
                Effect.zipRight(
                  access.apply(workspace.id, page.changes),
                  members.afterApply(workspace.id, page.changes)
                ),
            })
          ),
          Effect.catchTag("Transient", () =>
            fetchReplies(workspace, rest, conversationId, rootId)
          )
        );
    };

    const firstSeeing = (
      workspace: SyncWorkspace,
      accounts: readonly SyncAccount[],
      fetch: (
        session: ChatSession
      ) => Effect.Effect<ChangePage, ChatProviderError>
    ): Effect.Effect<void, SyncError> => {
      const [account, ...rest] = accounts;
      if (account === undefined) {
        return Effect.void;
      }
      return access.asAccount(workspace, account.id, fetch).pipe(
        Effect.flatMap(
          Option.match({
            onNone: () => firstSeeing(workspace, rest, fetch),
            onSome: (page) =>
              Effect.zipRight(
                access.apply(workspace.id, page.changes),
                members.afterApply(workspace.id, page.changes)
              ),
          })
        ),
        Effect.catchTag("Transient", () => firstSeeing(workspace, rest, fetch))
      );
    };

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
          );
        case "FetchUsergroups":
          return firstSeeing(workspace, accounts, (session) =>
            session.listUsergroups()
          );
        case "RefreshTeam":
          return Effect.forEach(
            accounts.slice(0, 1),
            (account) =>
              describeWorkspace(access, chatAccounts, workspace, account.id),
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

    const reconcileAll = (workspace: SyncWorkspace) =>
      Effect.gen(function* () {
        const [first] = yield* store.activeAccounts(workspace.id);
        if (first === undefined) {
          return;
        }
        const conversations = yield* store.accountConversations(first.id);
        yield* Effect.forEach(
          conversations.slice(0, RECONCILE_ALL_LIMIT),
          (conversation) =>
            jobs.enqueue({
              _tag: "ChatReconcile",
              workspaceId: workspace.id,
              conversationId: conversation.id,
            }),
          { discard: true }
        );
      });

    const process = (
      workspaceId: ChatWorkspaceId,
      provider: ChatProviderId,
      payload: unknown
    ) =>
      Effect.gen(function* () {
        const workspace = yield* store.workspace(workspaceId);
        if (Option.isNone(workspace) || typeof payload !== "string") {
          return;
        }
        const chatProvider: ChatProviderShape =
          yield* access.provider(provider);
        const decoded = yield* chatProvider
          .decode({ headers: {}, rawBody: payload })
          .pipe(Effect.orElseSucceed(() => undefined));
        if (decoded === undefined) {
          return;
        }
        const accounts = yield* store.activeAccounts(workspaceId);
        yield* fetchUnknown(workspace.value, decoded.changes, accounts);
        yield* access.apply(workspaceId, decoded.changes);
        yield* members.afterApply(workspaceId, decoded.changes);
        yield* Effect.forEach(
          decoded.followUps,
          (next) => followUp(workspace.value, accounts, next),
          { discard: true }
        );
      }).pipe(
        Effect.withSpan("ChatIngest.process"),
        Effect.annotateLogs({ workspaceId })
      );

    const verify = (provider: ChatProviderId, request: IngestRequest) =>
      Effect.flatMap(access.provider(provider), (chatProvider) =>
        chatProvider.verify(request)
      );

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
        Effect.annotateLogs({ workspaceId, deliveryId })
      );

    const fetchRepliesJob = (
      workspaceId: ChatWorkspaceId,
      conversationId: ExternalId,
      rootId: ExternalId
    ) =>
      Effect.gen(function* () {
        const workspace = yield* store.workspace(workspaceId);
        if (Option.isNone(workspace)) {
          return;
        }
        const accounts = yield* store.activeAccounts(workspaceId);
        yield* fetchReplies(workspace.value, accounts, conversationId, rootId);
      }).pipe(
        Effect.withSpan("ChatIngest.fetchReplies"),
        Effect.annotateLogs({ workspaceId })
      );

    return ChatIngest.of({
      fetchReplies: fetchRepliesJob,
      receive,
      process,
      processSealed,
      verify,
    });
  })
);
