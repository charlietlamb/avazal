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
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { Transient } from "@avazal/schema/providers/errors";
import { Context, Effect, Layer, Option } from "effect";
import { ingestPayloads } from "../../repositories/ingest-payload";
import { ChatJobs } from "../chat-jobs";
import type { SyncError } from "../connections/provider-access";
import { MemberResolve } from "../directory/member-resolve";
import { SyncStore, type SyncWorkspace } from "../sync-store";
import { taskSnapshots } from "../tasks/task-snapshots";
import { announcementsOf } from "./announcements";
import { followUpJobs } from "./follow-up-jobs";
import { ingestFollowUps } from "./ingest-follow-ups";
import { ingestDecoder, ingestReceiver, type Received } from "./ingest-receive";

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
    const tasks = yield* taskSnapshots;
    const payloads = yield* ingestPayloads;
    const jobs = yield* ChatJobs;
    const decode = yield* ingestDecoder;
    const { fetchUnknown, firstSeeing, followUp } = yield* ingestFollowUps;
    const announcements = yield* Effect.serviceOption(IngestAnnouncements);

    const announce = (workspace: SyncWorkspace, delivery: DecodedDelivery) =>
      Option.match(announcements, {
        onNone: () => Effect.void,
        onSome: ({ announce: send }) =>
          announcementsOf(workspace, delivery, (externalId) =>
            store.conversationIdOf(workspace.id, externalId)
          ).pipe(Effect.flatMap(send)),
      });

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
        yield* tasks.seen(workspaceId, changes);
        yield* announce(workspace.value, decoded.value);
        yield* Effect.forEach(
          followUpJobs(workspaceId, followUps),
          (job) => jobs.enqueue(job),
          { discard: true }
        );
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

    return ChatIngest.of({
      fetchReplies,
      followUps: runFollowUps,
      processSealed,
      receive,
      verify,
    });
  })
);
