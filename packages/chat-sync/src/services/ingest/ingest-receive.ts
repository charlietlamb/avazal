import type { IngestRequest } from "@avazal/chat/ports/chat-provider-types";
import type { ChatProviderId, ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { Cause, Duration, Effect, Option } from "effect";
import { ingestPayloads } from "../../repositories/ingest-payload";
import { ChatJobs } from "../chat-jobs";
import { ProviderAccess, type SyncError } from "../connections/provider-access";
import { SyncStore } from "../sync-store";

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

export const ingestDecoder = Effect.map(
  ProviderAccess,
  (access) => (provider: ChatProviderId, request: IngestRequest) =>
    Effect.flatMap(access.provider(provider), (chatProvider) =>
      chatProvider.decode(request).pipe(Effect.option)
    )
);

export const ingestReceiver = (
  process: (
    workspaceId: ChatWorkspaceId,
    provider: ChatProviderId,
    payload: string
  ) => Effect.Effect<void, SyncError>
) =>
  Effect.gen(function* () {
    const store = yield* SyncStore;
    const access = yield* ProviderAccess;
    const jobs = yield* ChatJobs;
    const payloads = yield* ingestPayloads;
    const decode = yield* ingestDecoder;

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

    const applyNow = (
      provider: ChatProviderId,
      workspaceId: ChatWorkspaceId,
      deliveryId: string,
      rawBody: string
    ) =>
      process(workspaceId, provider, rawBody).pipe(
        Effect.timeout(LIVE_APPLY_TIMEOUT),
        Effect.as<Delivered>("applied"),
        Effect.withSpan("ChatIngest.applyNow"),
        Effect.catchAllCause((cause) =>
          Cause.isInterruptedOnly(cause)
            ? Effect.interrupt
            : Effect.logInfo("chat delivery not applied live, queued").pipe(
                Effect.annotateLogs({
                  workspaceId,
                  cause: Cause.pretty(cause),
                }),
                Effect.zipRight(
                  enqueue(provider, workspaceId, deliveryId, rawBody)
                )
              )
        )
      );

    const deliver = (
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
        const outcomes = yield* Effect.forEach(workspaceIds, (workspaceId) =>
          applyNow(provider, workspaceId, deliveryId, rawBody)
        );
        return {
          challenge: Option.none(),
          applied: outcomes.filter((outcome) => outcome === "applied").length,
          enqueued: outcomes.filter((outcome) => outcome === "enqueued").length,
        } satisfies Received;
      }).pipe(
        Effect.onError(() =>
          store
            .forgetDelivery(provider, deliveryId)
            .pipe(
              Effect.zipRight(
                Effect.logWarning(
                  "chat delivery not delivered, released for retry"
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
          return { ...NOTHING_RECEIVED, challenge: Option.some(challenge) };
        }
        if (!(yield* store.recordDelivery(provider, deliveryId))) {
          yield* Effect.logInfo("chat delivery duplicate dropped");
          return NOTHING_RECEIVED;
        }
        return yield* deliver(
          provider,
          workspaceExternalId,
          deliveryId,
          request.rawBody
        );
      }).pipe(Effect.withSpan("ChatIngest.receive"));

    const verify = (provider: ChatProviderId, request: IngestRequest) =>
      Effect.flatMap(access.provider(provider), (chatProvider) =>
        chatProvider.verify(request)
      ).pipe(Effect.withSpan("ChatIngest.verify"));

    return { receive, verify };
  });
