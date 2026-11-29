import type {
  ChatChange,
  ChatChangeOf,
  IncomingMessage,
} from "@avazal/chat/domain/changes";
import type { InvalidSignature } from "@avazal/chat/domain/errors";
import type {
  ChatFollowUp,
  IngestRequest,
} from "@avazal/chat/ports/chat-provider-types";
import {
  type MessageArrival,
  MessageArrivals,
} from "@avazal/chat/ports/message-arrivals";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import type {
  ChatProviderId,
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { Transient } from "@avazal/schema/providers/errors";
import { Context, Effect, Layer, Option } from "effect";
import { ingestPayloads } from "../../repositories/ingest-payload";
import { ChatJobs } from "../chat-jobs";
import type { SyncError } from "../connections/provider-access";
import { MemberResolve } from "../directory/member-resolve";
import { GapCheck } from "../reconcile/gap-check";
import { AppReplies, type HeardMessage } from "../surfaces/app-replies";
import { IdentityWakes } from "../surfaces/identity-wakes";
import { SyncStore, type SyncWorkspace } from "../sync-store";
import { ingestFollowUps } from "./ingest-follow-ups";
import {
  ingestDecoder,
  ingestReceiver,
  type ProcessDelivery,
  type Received,
} from "./ingest-receive";

export interface ChatIngestShape {
  readonly fetchReplies: (
    workspaceId: ChatWorkspaceId,
    conversationId: ExternalId,
    rootId: ExternalId
  ) => Effect.Effect<void, SyncError>;
  readonly followUps: (
    workspaceId: ChatWorkspaceId,
    followUps: readonly ChatFollowUp[]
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

export const ChatIngestLive = Layer.effect(
  ChatIngest,
  Effect.gen(function* () {
    const store = yield* SyncStore;
    const chatStore = yield* ChatStore;
    const members = yield* MemberResolve;
    const payloads = yield* ingestPayloads;
    const jobs = yield* ChatJobs;
    const decode = yield* ingestDecoder;
    const { fetchUnknown, firstSeeing, followUp } = yield* ingestFollowUps;
    const arrivals = yield* Effect.serviceOption(MessageArrivals);
    const gaps = yield* GapCheck;

    const announce = (
      workspace: SyncWorkspace,
      changes: readonly ChatChange[],
      conversations: ReadonlyMap<string, ConversationId>,
      keep: (message: IncomingMessage) => boolean,
      hear: (message: HeardMessage) => Effect.Effect<void>
    ) =>
      Effect.forEach(
        changes.filter(
          (change): change is ChatChangeOf<"MessageUpserted"> =>
            change._tag === "MessageUpserted" && keep(change.message)
        ),
        (change) => {
          const conversationId = conversations.get(change.conversationId);
          return conversationId === undefined
            ? Effect.void
            : hear({
                conversationId,
                message: change.message,
                organizationId: workspace.organizationId,
                workspaceId: workspace.id,
              });
        },
        { discard: true }
      );

    const announceAppReplies = (
      workspace: SyncWorkspace,
      changes: readonly ChatChange[],
      conversations: ReadonlyMap<string, ConversationId>
    ) =>
      Effect.flatMap(
        Effect.serviceOption(AppReplies),
        Option.match({
          onNone: () => Effect.void,
          onSome: ({ seen }) =>
            announce(
              workspace,
              changes,
              conversations,
              (message) =>
                message.author._tag === "App" && message.thread !== null,
              seen
            ),
        })
      );

    const announceWakes = (
      workspace: SyncWorkspace,
      changes: readonly ChatChange[],
      conversations: ReadonlyMap<string, ConversationId>
    ) =>
      Effect.flatMap(
        Effect.serviceOption(IdentityWakes),
        Option.match({
          onNone: () => Effect.void,
          onSome: ({ heard }) =>
            announce(
              workspace,
              changes,
              conversations,
              (message) =>
                message.author._tag === "Member" && message.editedAt === null,
              heard
            ),
        })
      );

    const announceArrivals = (
      workspace: SyncWorkspace,
      changes: readonly ChatChange[],
      conversations: ReadonlyMap<string, ConversationId>
    ) =>
      Option.match(arrivals, {
        onNone: () => Effect.void,
        onSome: ({ arrived }) => {
          const found = changes.flatMap((change): MessageArrival[] => {
            if (
              change._tag !== "MessageUpserted" ||
              change.message.editedAt !== null ||
              change.message.system !== null
            ) {
              return [];
            }
            const conversationId = conversations.get(change.conversationId);
            return conversationId === undefined
              ? []
              : [
                  {
                    conversationId,
                    messageId: change.message.id,
                    organizationId: workspace.organizationId,
                  },
                ];
          });
          return found.length === 0 ? Effect.void : arrived(found);
        },
      });

    const checkGaps = (
      workspace: SyncWorkspace,
      changes: readonly ChatChange[],
      conversations: ReadonlyMap<string, ConversationId>
    ) =>
      gaps.active(
        workspace,
        [
          ...new Set(
            changes.flatMap((change) =>
              "conversationId" in change ? [change.conversationId] : []
            )
          ),
        ].flatMap((externalId) => {
          const id = conversations.get(externalId);
          return id === undefined ? [] : [id];
        })
      );

    const process: ProcessDelivery = (
      workspace,
      provider,
      payload,
      deliveryId
    ) =>
      Effect.gen(function* () {
        const decoded = yield* decode(provider, {
          headers: {},
          rawBody: payload,
        });
        if (Option.isNone(decoded)) {
          return true;
        }
        const { changes, followUps } = decoded.value;
        const accounts = yield* store.activeAccounts(workspace.id);
        const known = yield* fetchUnknown(workspace, changes, accounts);
        const applied = yield* chatStore.apply(workspace.id, changes, {
          accounts,
          conversations: known,
          ...(deliveryId === undefined
            ? {}
            : { delivery: { provider, deliveryId } }),
          live: true,
          organizationId: workspace.organizationId,
        });
        if (Option.isNone(applied)) {
          yield* Effect.logInfo("chat delivery duplicate dropped");
          return false;
        }
        const { conversations } = applied.value;
        yield* members.afterApply(workspace.id, changes);
        yield* announceAppReplies(workspace, changes, conversations);
        yield* announceArrivals(workspace, changes, conversations);
        yield* announceWakes(workspace, changes, conversations);
        yield* checkGaps(workspace, changes, conversations);
        if (followUps.length > 0) {
          yield* jobs.enqueue({
            _tag: "ChatFollowUps",
            workspaceId: workspace.id,
            followUps,
          });
        }
        return true;
      });

    const { receive, verify } = yield* ingestReceiver(process);

    const runFollowUps = (
      workspaceId: ChatWorkspaceId,
      followUps: readonly ChatFollowUp[]
    ) =>
      Effect.gen(function* () {
        const workspace = yield* store.workspace(workspaceId);
        if (Option.isNone(workspace)) {
          return;
        }
        const accounts = yield* store.activeAccounts(workspaceId);
        yield* Effect.forEach(
          followUps,
          (next) => followUp(workspace.value, accounts, next),
          { discard: true }
        );
      }).pipe(
        Effect.withSpan("ChatIngest.followUps"),
        Effect.annotateLogs({ workspaceId })
      );

    const processSealed = (
      workspaceId: ChatWorkspaceId,
      provider: ChatProviderId,
      deliveryId: string,
      sealedPayload: string
    ) =>
      Effect.all([
        store.workspace(workspaceId),
        payloads.open({ workspaceId, deliveryId }, sealedPayload),
      ]).pipe(
        Effect.flatMap(([workspace, payload]) =>
          Option.isSome(workspace) && Option.isSome(payload)
            ? Effect.asVoid(process(workspace.value, provider, payload.value))
            : Effect.logInfo("chat delivery for a destroyed scope dropped")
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

    return ChatIngest.of({
      fetchReplies,
      followUps: runFollowUps,
      processSealed,
      receive,
      verify,
    });
  })
);
