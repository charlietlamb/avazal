import { optionalRedacted } from "@avazal/config";
import { Database } from "@avazal/db/client";
import { githubDelivery } from "@avazal/db/schema";
import { JobQueue } from "@avazal/jobs";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import {
  HttpApiBuilder,
  HttpApiError,
  HttpServerRequest,
} from "@effect/platform";
import { Clock, Effect, Option, Redacted } from "effect";
import { GithubWake } from "../../worker/due-wakes";
import { githubDeliveryEnqueuer } from "../../worker/github-jobs";
import { githubDeliveryFacts, githubSignatureMatches } from "./github-delivery";
import { readBody } from "./signed-body";

const GITHUB_MAX_DELIVERY_BYTES = 25 * 1024 * 1024;

export const GithubWebhooksApiLive = HttpApiBuilder.group(
  AvazalApi,
  "githubWebhooks",
  (handlers) =>
    Effect.gen(function* () {
      const db = yield* Database;
      const enqueue = githubDeliveryEnqueuer(yield* JobQueue);
      const wake = yield* GithubWake;
      const enqueueReconcile = (delivery: {
        readonly id: string;
        readonly installationId: string | null;
      }) =>
        delivery.installationId
          ? enqueue({
              _tag: "ReconcileGithubDelivery",
              deliveryId: delivery.id,
            }).pipe(Effect.ignoreLogged)
          : Effect.void;
      const secret = yield* optionalRedacted("GITHUB_WEBHOOK_SECRET");
      return handlers.handle("events", () =>
        Effect.gen(function* () {
          if (Option.isNone(secret)) {
            return yield* new HttpApiError.ServiceUnavailable();
          }
          const request = yield* HttpServerRequest.HttpServerRequest;
          const body = yield* readBody(request, GITHUB_MAX_DELIVERY_BYTES);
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
          const inserted = yield* Effect.tryPromise({
            try: () =>
              db
                .insert(githubDelivery)
                .values({ ...delivery, receivedAt, dueAt: receivedAt })
                .onConflictDoNothing({ target: githubDelivery.id })
                .returning({ id: githubDelivery.id }),
            catch: () => new HttpApiError.ServiceUnavailable(),
          });
          if (inserted.length > 0) {
            yield* wake.nudge;
            yield* enqueueReconcile(delivery);
          }
        }).pipe(Effect.withSpan("Webhooks.githubEvents"))
      );
    })
);
