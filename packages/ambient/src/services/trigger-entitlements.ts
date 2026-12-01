import type { BillingShape } from "@avazal/billing/ports/billing";
import { Array as Arr, Effect } from "effect";

export const entitledTriggerOwners = Effect.fn("TriggerEntitlements.owners")(
  function* (
    billing: BillingShape,
    organizationId: string,
    ownerIds: readonly string[]
  ) {
    const owners = Arr.dedupe(ownerIds);
    if (owners.length === 0) {
      return new Set<string>();
    }
    if (yield* billing.entitled({ id: organizationId }, "triggers")) {
      return new Set(owners);
    }
    const entitled = yield* Effect.filter(
      owners,
      (entityId) =>
        billing.entitled({ id: organizationId, entityId }, "triggers"),
      { concurrency: 10 }
    );
    return new Set(entitled);
  }
);
