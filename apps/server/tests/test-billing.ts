import { Billing, BillingUnavailable } from "@avazal/billing/ports/billing";
import type { Entitlement } from "@avazal/schema/billing";
import { WorkspaceFeature } from "@avazal/schema/workspace-features";
import { Context, Effect, Layer, Ref } from "effect";

class WithheldEntitlements extends Context.Tag(
  "@avazal/server/tests/WithheldEntitlements"
)<WithheldEntitlements, Ref.Ref<ReadonlySet<string>>>() {}

class UserEntitlements extends Context.Tag(
  "@avazal/server/tests/UserEntitlements"
)<UserEntitlements, Ref.Ref<ReadonlySet<string>>>() {}

const userGrantKey = (
  organizationId: string,
  userId: string,
  entitlement: Entitlement
) => JSON.stringify([organizationId, userId, entitlement]);

export const grantUser = (
  organizationId: string,
  userId: string,
  entitlement: Entitlement
) =>
  Effect.flatMap(UserEntitlements, (ref) =>
    Ref.update(
      ref,
      (keys) =>
        new Set([...keys, userGrantKey(organizationId, userId, entitlement)])
    )
  );

const grantKey = (organizationId: string, entitlement: Entitlement) =>
  `${organizationId}:${entitlement}`;

export const withhold = (organizationId: string, entitlement: Entitlement) =>
  Effect.flatMap(WithheldEntitlements, (ref) =>
    Ref.update(
      ref,
      (keys) => new Set([...keys, grantKey(organizationId, entitlement)])
    )
  );

export const withholdWorkspaceFeatures = (organizationId: string) =>
  Effect.forEach(
    WorkspaceFeature.literals,
    (feature) => withhold(organizationId, feature),
    { discard: true }
  );

export const TestBilling = Layer.effect(
  Billing,
  Effect.gen(function* () {
    const withheld = yield* WithheldEntitlements;
    const users = yield* UserEntitlements;
    return Billing.of({
      entitled: (customer, entitlement) =>
        Effect.gen(function* () {
          const keys = yield* Ref.get(withheld);
          const grants = yield* Ref.get(users);
          return (
            !keys.has(grantKey(customer.id, entitlement)) ||
            (customer.entityId !== undefined &&
              grants.has(
                userGrantKey(customer.id, customer.entityId, entitlement)
              ))
          );
        }),
      register: () => Effect.void,
      track: () => Effect.void,
      account: () =>
        Effect.fail(new BillingUnavailable({ reason: "Billing is off" })),
    });
  })
).pipe(
  Layer.provideMerge(
    Layer.mergeAll(
      Layer.effect(UserEntitlements, Ref.make<ReadonlySet<string>>(new Set())),
      Layer.effect(
        WithheldEntitlements,
        Ref.make<ReadonlySet<string>>(new Set())
      )
    )
  )
);
