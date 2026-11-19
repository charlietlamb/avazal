import { optionalRedacted } from "@avazal/config";
import { Database } from "@avazal/db/client";
import { githubDelivery } from "@avazal/db/schema";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import {
  HttpApiBuilder,
  HttpApiError,
  HttpServerRequest,
} from "@effect/platform";
import { Clock, Effect, Option, Redacted, Stream } from "effect";
import { githubDeliveryFacts, githubSignatureMatches } from "./github-delivery";

const GITHUB_MAX_DELIVERY_BYTES = 25 * 1024 * 1024;

const readDeliveryBody = (request: HttpServerRequest.HttpServerRequest) =>
  Effect.gen(function* () {
    const chunks: Uint8Array[] = [];
    const length = yield* request.stream.pipe(
      Stream.runFoldWhile(
        0,
        (length) => length <= GITHUB_MAX_DELIVERY_BYTES,
        (length, chunk) => {
          const next = length + chunk.byteLength;
          if (next <= GITHUB_MAX_DELIVERY_BYTES) {
            chunks.push(chunk);
          }
          return next;
        }
      ),
      Effect.mapError(() => new HttpApiError.BadRequest())
    );
    return length <= GITHUB_MAX_DELIVERY_BYTES
      ? Buffer.concat(chunks, length)
      : yield* new HttpApiError.BadRequest();
  });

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
          const body = yield* readDeliveryBody(request);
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
