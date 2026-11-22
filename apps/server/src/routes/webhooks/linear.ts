import { notifyRealtime } from "@avazal/chat/repositories/members/presence";
import { Database } from "@avazal/db/client";
import { linearDelivery } from "@avazal/db/schema";
import { LinearConfig } from "@avazal/linear/linear-config";
import { LinearConnections } from "@avazal/linear/repositories/linear-connections";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import {
  HttpApiBuilder,
  HttpApiError,
  HttpServerRequest,
} from "@effect/platform";
import { Clock, Effect, Option, Redacted } from "effect";
import { isLinearRevocation, linearDeliveryFacts } from "./linear-delivery";
import { hmacSha256Matches, readBody } from "./signed-body";

const LINEAR_MAX_DELIVERY_BYTES = 1024 * 1024;

export const LinearWebhooksApiLive = HttpApiBuilder.group(
  AvazalApi,
  "linearWebhooks",
  (handlers) =>
    Effect.gen(function* () {
      const db = yield* Database;
      const connections = yield* LinearConnections;
      const { webhookSecret: secret } = yield* LinearConfig;
      return handlers.handle("events", () =>
        Effect.gen(function* () {
          if (Option.isNone(secret)) {
            return yield* new HttpApiError.ServiceUnavailable();
          }
          const request = yield* HttpServerRequest.HttpServerRequest;
          const body = yield* readBody(request, LINEAR_MAX_DELIVERY_BYTES);
          if (
            !hmacSha256Matches(
              Redacted.value(secret.value),
              body,
              request.headers["linear-signature"]
            )
          ) {
            return yield* new HttpApiError.Unauthorized();
          }
          const now = yield* Clock.currentTimeMillis;
          const delivery = linearDeliveryFacts(request.headers, body, now);
          if (!delivery) {
            return yield* new HttpApiError.BadRequest();
          }
          const stored = yield* Effect.tryPromise({
            try: () =>
              db
                .insert(linearDelivery)
                .values({ ...delivery, receivedAt: new Date(now) })
                .onConflictDoNothing({ target: linearDelivery.id })
                .returning({ id: linearDelivery.id }),
            catch: () => new HttpApiError.ServiceUnavailable(),
          });
          if (isLinearRevocation(delivery)) {
            yield* connections.forget(delivery.linearOrganizationId);
          } else if (stored.length > 0 && delivery.issueId !== null) {
            const issueIds = [delivery.issueId];
            const organizations = yield* connections.organizationsOf(
              delivery.linearOrganizationId
            );
            yield* Effect.forEach(organizations, (organizationId) =>
              Effect.promise(() =>
                notifyRealtime(db, organizationId, {
                  _tag: "LinearChanged",
                  issueIds,
                })
              )
            );
          }
        }).pipe(Effect.withSpan("Webhooks.linearEvents"))
      );
    })
);
