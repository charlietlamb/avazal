import { ChatIngest } from "@avazal/chat-sync/ingest";
import { SLACK_PROVIDER_ID } from "@avazal/slack/wire";
import { HttpApiError, HttpServerRequest } from "@effect/platform";
import { Effect, Option } from "effect";

const ingestRequest = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest;
  const rawBody = yield* request.text.pipe(
    Effect.mapError(() => new HttpApiError.Unauthorized())
  );
  return { headers: { ...request.headers }, rawBody };
});

export const slackEvents = () =>
  Effect.gen(function* () {
    const request = yield* ingestRequest;
    const received = yield* (yield* ChatIngest)
      .receive(SLACK_PROVIDER_ID, request, { trusted: false })
      .pipe(
        Effect.catchTag("InvalidSignature", () =>
          Effect.fail(new HttpApiError.Unauthorized())
        ),
        Effect.catchTags({
          Transient: Effect.die,
          RateLimited: Effect.die,
          ProviderUnavailable: Effect.die,
        })
      );
    return Option.match(received.challenge, {
      onNone: () => ({}),
      onSome: (challenge) => ({ challenge }),
    });
  }).pipe(Effect.withSpan("Webhooks.slackEvents"));

export const slackInteractivity = () =>
  Effect.gen(function* () {
    const request = yield* ingestRequest;
    yield* (yield* ChatIngest).verify(SLACK_PROVIDER_ID, request).pipe(
      Effect.catchTag("InvalidSignature", () =>
        Effect.fail(new HttpApiError.Unauthorized())
      ),
      Effect.catchTags({
        Transient: Effect.die,
        RateLimited: Effect.die,
        ProviderUnavailable: Effect.die,
      })
    );
    yield* Effect.logInfo("slack interactivity received");
  }).pipe(Effect.withSpan("Webhooks.slackInteractivity"));
