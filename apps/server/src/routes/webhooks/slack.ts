import { ChatIngest } from "@avazal/chat-sync/services/ingest/ingest";
import { AppReplies } from "@avazal/chat-sync/services/surfaces/app-replies";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { SLACK_PROVIDER_ID } from "@avazal/slack/transport/wire";
import {
  HttpApiBuilder,
  HttpApiError,
  HttpServerRequest,
} from "@effect/platform";
import { Effect, Option } from "effect";
import { readBody } from "./signed-body";

const SLACK_MAX_DELIVERY_BYTES = 1024 * 1024;

const decoder = new TextDecoder();

const ingestRequest = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest;
  const body = yield* readBody(request, SLACK_MAX_DELIVERY_BYTES);
  return { headers: { ...request.headers }, rawBody: decoder.decode(body) };
});

const unavailable = () => Effect.fail(new HttpApiError.ServiceUnavailable());

const ingestFailures = {
  InvalidSignature: () => Effect.fail(new HttpApiError.Unauthorized()),
  Transient: unavailable,
  RateLimited: unavailable,
  ProviderUnavailable: unavailable,
};

export const ChatWebhooksApiLive = HttpApiBuilder.group(
  AvazalApi,
  "chatWebhooks",
  (handlers) =>
    Effect.gen(function* () {
      const ingest = yield* ChatIngest;
      const appReplies = yield* AppReplies;

      return handlers
        .handle("slackEvents", () =>
          Effect.gen(function* () {
            const received = yield* ingest
              .receive(SLACK_PROVIDER_ID, yield* ingestRequest, {
                trusted: false,
              })
              .pipe(
                Effect.provideService(AppReplies, appReplies),
                Effect.catchTags(ingestFailures)
              );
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
