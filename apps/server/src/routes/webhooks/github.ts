import { optionalRedacted } from "@avazal/config";
import { Database } from "@avazal/db/client";
import { githubDelivery } from "@avazal/db/schema";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import {
  HttpApiBuilder,
  HttpApiError,
  HttpServerRequest,
} from "@effect/platform";
import { Clock, Effect, Option, Redacted } from "effect";
import { githubDeliveryFacts, githubSignatureMatches } from "./github-delivery";

export const GithubWebhooksApiLive = HttpApiBuilder.group(
  AvazalApi,
  "githubWebhooks",
  (handlers) =>
    Effect.gen(function* () {
      const db = yield* Database;
      const secret = yield* optionalRedacted("GITHUB_WEBHOOK_SECRET");
      return handlers.handle("events", () =>
        Effect.gen(function* () {
          if (Option.isNone(secret)) {
            return yield* new HttpApiError.ServiceUnavailable();
          }
          const request = yield* HttpServerRequest.HttpServerRequest;
          const bytes = yield* request.arrayBuffer.pipe(
            Effect.mapError(() => new HttpApiError.BadRequest())
          );
          const body = new Uint8Array(bytes);
          if (
            !githubSignatureMatches(
              Redacted.value(secret.value),
              body,
              request.headers["x-hub-signature-256"]
            )
          ) {
            return yield* new HttpApiError.Unauthorized();
          }
          const delivery = githubDeliveryFacts(request.headers, body);
          if (!delivery) {
            return yield* new HttpApiError.BadRequest();
          }
          const receivedAt = new Date(yield* Clock.currentTimeMillis);
          yield* Effect.tryPromise({
            try: () =>
              db
                .insert(githubDelivery)
                .values({ ...delivery, receivedAt })
                .onConflictDoNothing({ target: githubDelivery.id }),
            catch: () => new HttpApiError.ServiceUnavailable(),
          });
        }).pipe(Effect.withSpan("Webhooks.githubEvents"))
      );
    })
);
