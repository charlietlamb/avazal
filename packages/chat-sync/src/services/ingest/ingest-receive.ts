import type { IngestRequest } from "@avazal/chat/ports/chat-provider-types";
import type { ChatProviderId } from "@avazal/schema/chat/ids";
import { Effect, Option } from "effect";
import { ingestPayloads } from "../../repositories/ingest-payload";
import { ChatJobs } from "../chat-jobs";
import { ProviderAccess } from "../connections/provider-access";
import { SyncStore } from "../sync-store";

export interface Received {
  readonly challenge: Option.Option<string>;
  readonly enqueued: number;
}

const NOTHING_RECEIVED: Received = {
  challenge: Option.none(),
  enqueued: 0,
};

export const ingestReceiver = Effect.gen(function* () {
  const store = yield* SyncStore;
  const access = yield* ProviderAccess;
  const jobs = yield* ChatJobs;
  const payloads = yield* ingestPayloads;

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

  const verify = (provider: ChatProviderId, request: IngestRequest) =>
    Effect.flatMap(access.provider(provider), (chatProvider) =>
      chatProvider.verify(request)
    ).pipe(Effect.withSpan("ChatIngest.verify"));

  return { decode, receive, verify };
});
