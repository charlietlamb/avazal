import { Shipments } from "@avazal/ambient/ports/shipments";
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
import { linearCompletion } from "./linear-completion";
import {
  completedIssue,
  isLinearRevocation,
  linearDeliveryFacts,
} from "./linear-delivery";
import { hmacSha256Matches, readBody } from "./signed-body";

const LINEAR_MAX_DELIVERY_BYTES = 1024 * 1024;

export const LinearWebhooksApiLive = HttpApiBuilder.group(
  AvazalApi,
  "linearWebhooks",
  (handlers) =>
    Effect.gen(function* () {
      const db = yield* Database;
      const connections = yield* LinearConnections;
      const shipments = yield* Shipments;
      const { webhookSecret: secret } = yield* LinearConfig;
      const complete = linearCompletion(db, connections, shipments);
      const announce = (linearOrganizationId: string, issueId: string) =>
        Effect.flatMap(
          connections.organizationsOf(linearOrganizationId),
          (organizations) =>
            Effect.forEach(organizations, (organizationId) =>
              Effect.promise(() =>
                notifyRealtime(db, organizationId, {
                  _tag: "LinearChanged",
                  issueIds: [issueId],
                })
              )
            )
        );
      const settle = (
        delivery: NonNullable<ReturnType<typeof linearDeliveryFacts>>,
        isNew: boolean
      ) => {
        if (isLinearRevocation(delivery)) {
          return connections.forget(delivery.linearOrganizationId);
        }
        return isNew && delivery.issueId !== null
          ? announce(delivery.linearOrganizationId, delivery.issueId)
          : Effect.void;
      };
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
          yield* settle(delivery, stored.length > 0);
          const completed = completedIssue(body);
          if (completed) {
            yield* complete(delivery.id, completed, new Date(now));
          }
        }).pipe(Effect.withSpan("Webhooks.linearEvents"))
      );
    })
);
