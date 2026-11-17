import { ChatIngest } from "@avazal/chat-sync/services/ingest/ingest";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { SLACK_PROVIDER_ID } from "@avazal/slack/transport/wire";
import {
  HttpApiBuilder,
  HttpApiError,
  HttpServerRequest,
} from "@effect/platform";
import { Effect, Option } from "effect";

const ingestRequest = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest;
  const rawBody = yield* request.text.pipe(
    Effect.mapError(() => new HttpApiError.Unauthorized())
  );
  return { headers: { ...request.headers }, rawBody };
});

const ingestFailures = {
  InvalidSignature: () => Effect.fail(new HttpApiError.Unauthorized()),
  Transient: Effect.die,
  ConversationRefused: Effect.die,
  RateLimited: Effect.die,
  ProviderUnavailable: Effect.die,
};

export const ChatWebhooksApiLive = HttpApiBuilder.group(
  AvazalApi,
  "chatWebhooks",
  (handlers) =>
    Effect.gen(function* () {
      const ingest = yield* ChatIngest;

      return handlers
        .handle("slackEvents", () =>
          Effect.gen(function* () {
            const received = yield* ingest
              .receive(SLACK_PROVIDER_ID, yield* ingestRequest, {
                trusted: false,
              })
              .pipe(Effect.catchTags(ingestFailures));
            return Option.match(received.challenge, {
              onNone: () => ({}),
              onSome: (challenge) => ({ challenge }),
            });
          }).pipe(Effect.withSpan("Webhooks.slackEvents"))
        )
        .handle("slackInteractivity", () =>
          Effect.gen(function* () {
            yield* ingest
              .verify(SLACK_PROVIDER_ID, yield* ingestRequest)
              .pipe(Effect.catchTags(ingestFailures));
            yield* Effect.logInfo("slack interactivity received");
          }).pipe(Effect.withSpan("Webhooks.slackInteractivity"))
        );
    })
);
