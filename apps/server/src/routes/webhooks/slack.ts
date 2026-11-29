import { ChatIngest } from "@avazal/chat-sync/services/ingest/ingest";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { SLACK_PROVIDER_ID } from "@avazal/slack/transport/wire";
import {
  HttpApiBuilder,
  HttpApiError,
  HttpServerRequest,
  HttpServerResponse,
} from "@effect/platform";
import { Effect, Option } from "effect";
import { SlackInteractions } from "../../assistant/slack-interactions";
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
      const interactions = yield* SlackInteractions;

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
        .handleRaw("slackInteractivity", () =>
          Effect.gen(function* () {
            const reply = yield* interactions
              .receive(yield* ingestRequest, { trusted: false })
              .pipe(Effect.catchTags(ingestFailures));
            return Option.match(reply, {
              onNone: () => HttpServerResponse.empty({ status: 200 }),
              onSome: (body) => HttpServerResponse.unsafeJson(body),
            });
          }).pipe(Effect.withSpan("Webhooks.slackInteractivity"))
        );
    })
);
