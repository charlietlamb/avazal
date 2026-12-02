import type {
  DecodedDelivery,
  IngestRequest,
} from "@avazal/chat/ports/chat-provider-types";
import type { ChatProviderId, ChatWorkspaceId } from "@avazal/schema/chat/ids";
import type { Transient } from "@avazal/schema/providers/errors";
import { Cause, Duration, Effect, Option } from "effect";
import { ingestPayloads } from "../../repositories/ingest-payload";
import { ChatJobs } from "../chat-jobs";
import { ProviderAccess, type SyncError } from "../connections/provider-access";
import { SyncStore, type SyncWorkspace } from "../sync-store";
import { VerifiedIngestInbox } from "./verified-ingest-inbox";

export interface Received {
  readonly applied: number;
  readonly challenge: Option.Option<string>;
  readonly enqueued: number;
}

const NOTHING_RECEIVED: Received = {
  applied: 0,
  challenge: Option.none(),
  enqueued: 0,
};

const LIVE_APPLY_TIMEOUT = Duration.seconds(2);

type Delivered = "applied" | "enqueued" | "dropped";

type Deliver = (
  provider: ChatProviderId,
  workspace: SyncWorkspace,
  deliveryId: string,
  rawBody: string
) => Effect.Effect<Delivered, Transient | SyncError>;

export const ingestDecoder = Effect.map(
  ProviderAccess,
  (access) => (provider: ChatProviderId, request: IngestRequest) =>
    Effect.flatMap(access.provider(provider), (chatProvider) =>
      chatProvider.decode(request).pipe(Effect.option)
    )
);

export type ProcessDelivery = (
  workspace: SyncWorkspace,
  provider: ChatProviderId,
  payload: string,
  deliveryId: string,
  mode: "direct" | "queued" | "inbox"
) => Effect.Effect<boolean, SyncError>;

export const ingestReceiver = (process: ProcessDelivery) =>
  Effect.gen(function* () {
    const store = yield* SyncStore;
    const access = yield* ProviderAccess;
    const jobs = yield* ChatJobs;
    const payloads = yield* ingestPayloads;
    const decode = yield* ingestDecoder;
    const inbox = yield* Effect.serviceOption(VerifiedIngestInbox);

    const enqueue = (
      provider: ChatProviderId,
      workspaceId: ChatWorkspaceId,
      deliveryId: string,
      rawBody: string
    ) =>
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
        Effect.as<Delivered>("enqueued"),
        Effect.catchTag("IngestPayloadTooLarge", (error) =>
          Effect.logWarning(
            "chat delivery too large for the job queue, dropped"
          ).pipe(
            Effect.annotateLogs({ workspaceId, bytes: error.bytes }),
            Effect.as<Delivered>("dropped")
          )
        )
      );

    const queue = (
      provider: ChatProviderId,
      workspaceId: ChatWorkspaceId,
      deliveryId: string,
      rawBody: string
    ) => {
      const delivery = { provider, deliveryId };
      return Effect.flatMap(
        store.recordDelivery(workspaceId, delivery),
        (claimed) =>
          claimed
            ? enqueue(provider, workspaceId, deliveryId, rawBody).pipe(
                Effect.onError(() =>
                  store
                    .forgetDelivery(workspaceId, delivery)
                    .pipe(
                      Effect.zipRight(
                        Effect.logWarning(
                          "chat delivery not delivered, released for retry"
                        )
                      )
                    )
                )
              )
            : Effect.as(
                Effect.logInfo("chat delivery duplicate dropped"),
                "dropped" as const
              )
      );
    };

    const queued: Deliver = (provider, workspace, deliveryId, rawBody) =>
      queue(provider, workspace.id, deliveryId, rawBody);

    const applyNow: Deliver = (provider, workspace, deliveryId, rawBody) =>
      process(workspace, provider, rawBody, deliveryId, "direct").pipe(
        Effect.timeout(LIVE_APPLY_TIMEOUT),
        Effect.map((applied): Delivered => (applied ? "applied" : "dropped")),
        Effect.withSpan("ChatIngest.applyNow"),
        Effect.catchAllCause((cause) =>
          Cause.isInterruptedOnly(cause)
            ? Effect.interrupt
            : Effect.logInfo("chat delivery not applied live, queued").pipe(
                Effect.annotateLogs({
                  workspaceId: workspace.id,
                  cause: Cause.pretty(cause),
                }),
                Effect.zipRight(
                  queue(provider, workspace.id, deliveryId, rawBody)
                )
              )
        )
      );

    const deliverWorkspace = (
      via: Deliver,
      provider: ChatProviderId,
      workspace: SyncWorkspace,
      decoded: DecodedDelivery,
      rawBody: string
    ): Effect.Effect<Delivered, Transient | SyncError> =>
      Effect.gen(function* () {
        if (Option.isSome(inbox)) {
          const persisted = yield* inbox.value.persist({
            workspace,
            decoded,
            rawBody,
            lookup: (externalId) =>
              store.conversationIdOf(workspace.id, externalId),
          });
          if (Option.isSome(persisted)) {
            return persisted.value ? "enqueued" : "dropped";
          }
        }
        return yield* via(provider, workspace, decoded.deliveryId, rawBody);
      });

    const deliver = (
      via: Deliver,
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
          return { ...NOTHING_RECEIVED, challenge: Option.some(challenge) };
        }
        const workspaces = yield* store.workspacesFor(
          provider,
          workspaceExternalId
        );
        const outcomes = yield* Effect.forEach(workspaces, (workspace) =>
          deliverWorkspace(
            via,
            provider,
            workspace,
            decoded.value,
            request.rawBody
          )
        ).pipe(Effect.annotateLogs({ deliveryId }));
        return {
          challenge: Option.none(),
          applied: outcomes.filter((outcome) => outcome === "applied").length,
          enqueued: outcomes.filter((outcome) => outcome === "enqueued").length,
        } satisfies Received;
      });

    const receive = (
      provider: ChatProviderId,
      request: IngestRequest,
      options: { readonly trusted: boolean }
    ) =>
      deliver(applyNow, provider, request, options).pipe(
        Effect.withSpan("ChatIngest.receive")
      );

    const accept = (provider: ChatProviderId, request: IngestRequest) =>
      deliver(queued, provider, request, { trusted: false }).pipe(
        Effect.withSpan("ChatIngest.accept")
      );

    const verify = (provider: ChatProviderId, request: IngestRequest) =>
      Effect.flatMap(access.provider(provider), (chatProvider) =>
        chatProvider.verify(request)
      ).pipe(Effect.withSpan("ChatIngest.verify"));

    return { accept, receive, verify };
  });
