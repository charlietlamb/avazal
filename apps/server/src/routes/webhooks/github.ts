import {
  type LinkedPullRequest,
  SessionLinks,
} from "@avazal/agents/services/session-links";
import { optionalRedacted } from "@avazal/config";
import { Database } from "@avazal/db/client";
import { githubDelivery, githubInstallation } from "@avazal/db/schema";
import { JobQueue } from "@avazal/jobs";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import {
  HttpApiBuilder,
  HttpApiError,
  HttpServerRequest,
} from "@effect/platform";
import { eq } from "drizzle-orm";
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
      const sessionLinks = yield* SessionLinks;
      const reportLinked = (
        installationId: string | null,
        linked: Option.Option<LinkedPullRequest>
      ) =>
        Effect.gen(function* () {
          if (installationId === null || Option.isNone(linked)) {
            return;
          }
          const installations = yield* Effect.promise(() =>
            db
              .select({ organizationId: githubInstallation.organizationId })
              .from(githubInstallation)
              .where(eq(githubInstallation.id, installationId))
          );
          yield* Effect.forEach(
            installations,
            ({ organizationId }) =>
              sessionLinks.report(organizationId, linked.value),
            { discard: true }
          );
        }).pipe(
          Effect.catchAllCause((cause) =>
            Effect.logError("linked pull request not reported", cause)
          )
        );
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
          const parsed = githubDeliveryFacts(request.headers, body);
          if (!parsed) {
            return yield* new HttpApiError.BadRequest();
          }
          const { linked, ...delivery } = parsed;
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
            yield* reportLinked(delivery.installationId, linked);
          }
        }).pipe(Effect.withSpan("Webhooks.githubEvents"))
      );
    })
);
