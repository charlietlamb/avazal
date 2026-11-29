import type { Shipments } from "@avazal/ambient/ports/shipments";
import type { Database } from "@avazal/db/client";
import { linearDelivery } from "@avazal/db/schema";
import type { LinearConnectionsShape } from "@avazal/linear/repositories/linear-connections";
import { HttpApiError } from "@effect/platform";
import { and, eq, isNull } from "drizzle-orm";
import { Effect } from "effect";
import type { completedIssue } from "./linear-delivery";

type CompletedIssue = NonNullable<ReturnType<typeof completedIssue>>;

export const linearCompletion = (
  db: typeof Database.Service,
  connections: Pick<LinearConnectionsShape, "organizationsOf">,
  shipments: typeof Shipments.Service
) => {
  const unhandled = (deliveryId: string) =>
    and(eq(linearDelivery.id, deliveryId), isNull(linearDelivery.handledAt));
  return (deliveryId: string, issue: CompletedIssue, now: Date) =>
    Effect.gen(function* () {
      const pending = yield* Effect.tryPromise({
        try: () =>
          db
            .select({ id: linearDelivery.id })
            .from(linearDelivery)
            .where(unhandled(deliveryId)),
        catch: () => new HttpApiError.ServiceUnavailable(),
      });
      if (pending.length === 0) {
        return;
      }
      const organizations = yield* connections.organizationsOf(
        issue.linearOrganizationId
      );
      yield* Effect.forEach(
        organizations,
        (organizationId) =>
          shipments.shipped(organizationId, {
            _tag: "IssueClosed",
            issueId: issue.issueId,
            title: issue.title,
          }),
        { discard: true }
      );
      yield* Effect.tryPromise({
        try: () =>
          db
            .update(linearDelivery)
            .set({ handledAt: now })
            .where(unhandled(deliveryId)),
        catch: () => new HttpApiError.ServiceUnavailable(),
      });
    }).pipe(Effect.withSpan("LinearCompletion.ship"));
};
