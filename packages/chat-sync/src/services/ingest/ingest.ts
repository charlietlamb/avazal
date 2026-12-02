import type { ChatChange } from "@avazal/chat/domain/changes";
import type { InvalidSignature } from "@avazal/chat/domain/errors";
import type {
  ChatFollowUp,
  DecodedDelivery,
  IngestRequest,
} from "@avazal/chat/ports/chat-provider-types";
import { IngestAnnouncements } from "@avazal/chat/ports/ingest-announcements";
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
import { SyncStore, type SyncWorkspace } from "../sync-store";
import { taskSnapshots } from "../tasks/task-snapshots";
import { announcementsOf } from "./announcements";
import { followUpJobs } from "./follow-up-jobs";
import { ingestFollowUps } from "./ingest-follow-ups";
import {
  ingestDecoder,
  ingestReceiver,
  type ProcessDelivery,
  type Received,
} from "./ingest-receive";
import { VerifiedIngestInbox } from "./verified-ingest-inbox";

export interface ChatIngestShape {
  readonly accept: (
    provider: ChatProviderId,
    request: IngestRequest
  ) => Effect.Effect<Received, Transient | SyncError | InvalidSignature>;
  readonly fetchReplies: (
    workspaceId: ChatWorkspaceId,
    conversationId: ExternalId,
    rootId: ExternalId
  ) => Effect.Effect<void, SyncError>;
  readonly followUps: (
    workspaceId: ChatWorkspaceId,
    followUps: readonly ChatFollowUp[]
  ) => Effect.Effect<void, SyncError>;
  readonly processPersisted: (
    workspaceId: ChatWorkspaceId,
    provider: ChatProviderId,
    deliveryId: string,
    payload: string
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
    const tasks = yield* taskSnapshots;
    const payloads = yield* ingestPayloads;
    const jobs = yield* ChatJobs;
    const decode = yield* ingestDecoder;
    const { fetchUnknown, firstSeeing, followUp } = yield* ingestFollowUps;
    const announcements = yield* Effect.serviceOption(IngestAnnouncements);
    const inbox = yield* Effect.serviceOption(VerifiedIngestInbox);
    const gaps = yield* GapCheck;

    const announce = (
      workspace: SyncWorkspace,
      delivery: DecodedDelivery,
      conversations: ReadonlyMap<string, ConversationId>
    ) =>
      Option.match(announcements, {
        onNone: () => Effect.void,
        onSome: ({ announce: send }) =>
          announcementsOf(workspace, delivery, (externalId) =>
            Option.match(Option.fromNullable(conversations.get(externalId)), {
              onNone: () => store.conversationIdOf(workspace.id, externalId),
              onSome: Effect.succeedSome,
            })
          ).pipe(Effect.flatMap(send)),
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
      deliveryId,
      mode
    ) =>
      Effect.gen(function* () {
        const decoded = yield* decode(provider, {
          headers: {},
          rawBody: payload,
        });
        if (Option.isNone(decoded)) {
          return true;
        }
        const { followUps } = decoded.value;
        const accounts = yield* store.activeAccounts(workspace.id);
        const { known, discovered } = yield* fetchUnknown(
          workspace,
          decoded.value.changes,
          accounts,
          provider === "slack" && mode !== "inbox"
        );
        const changes =
          discovered.length === 0
            ? decoded.value.changes
            : [...discovered, ...decoded.value.changes];
        const applied = yield* chatStore.apply(workspace.id, changes, {
          accounts,
          conversations: known,
          ...(mode === "queued" && provider !== "slack"
            ? {}
            : { delivery: { provider, deliveryId, mode } }),
          live: true,
          organizationId: workspace.organizationId,
        });
        if (Option.isNone(applied)) {
          yield* Effect.logInfo("chat delivery duplicate dropped");
          return false;
        }
        const { conversations } = applied.value;
        yield* members.afterApply(workspace.id, changes);
        yield* tasks.seen(workspace.id, changes);
        yield* announce(workspace, decoded.value, conversations);
        yield* checkGaps(workspace, decoded.value.changes, conversations);
        yield* Effect.forEach(
          followUpJobs(workspace.id, followUps),
          (job) => jobs.enqueue(job),
          { discard: true }
        );
        return true;
      });

    const { accept, receive, verify } = yield* ingestReceiver(process);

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

    const processPersisted = Effect.fn("ChatIngest.processPersisted")(
      function* (
        workspaceId: ChatWorkspaceId,
        provider: ChatProviderId,
        deliveryId: string,
        payload: string
      ) {
        const workspace = yield* store.workspace(workspaceId);
        if (Option.isSome(workspace)) {
          yield* process(
            workspace.value,
            provider,
            payload,
            deliveryId,
            "inbox"
          );
        }
      }
    );

    const processSealed = Effect.fn("ChatIngest.processSealed")(
      function* (
        workspaceId: ChatWorkspaceId,
        provider: ChatProviderId,
        deliveryId: string,
        sealedPayload: string
      ) {
        if (
          Option.isSome(inbox) &&
          (yield* inbox.value.signedOwns(provider, workspaceId, deliveryId))
        ) {
          return;
        }
        const [workspace, payload] = yield* Effect.all([
          store.workspace(workspaceId),
          payloads.open({ workspaceId, deliveryId }, sealedPayload),
        ]);
        if (Option.isNone(workspace) || Option.isNone(payload)) {
          yield* Effect.logInfo("chat delivery for a destroyed scope dropped");
          return;
        }
        if (workspace.value.provider !== provider) {
          return;
        }
        yield* process(
          workspace.value,
          provider,
          payload.value,
          deliveryId,
          "queued"
        );
      },
      (effect, workspaceId, _provider, deliveryId) =>
        Effect.annotateLogs(effect, { workspaceId, deliveryId })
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
      accept,
      fetchReplies,
      followUps: runFollowUps,
      processSealed,
      processPersisted,
      receive,
      verify,
    });
  })
);
