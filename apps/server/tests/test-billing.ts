import { Billing, BillingUnavailable } from "@avazal/billing/ports/billing";
import type { Entitlement } from "@avazal/schema/billing";
import { Context, Effect, Layer, Ref } from "effect";

class WaitlistedWorkspaces extends Context.Tag(
  "@avazal/server/tests/WaitlistedWorkspaces"
)<WaitlistedWorkspaces, Ref.Ref<ReadonlySet<string>>>() {}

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

export const waitlist = (organizationId: string) =>
  Effect.flatMap(WaitlistedWorkspaces, (ref) =>
    Ref.update(ref, (ids) => new Set([...ids, organizationId]))
  );

export const approve = (organizationId: string) =>
  Effect.flatMap(WaitlistedWorkspaces, (ref) =>
    Ref.update(
      ref,
      (ids) => new Set([...ids].filter((id) => id !== organizationId))
    )
  );

export const withhold = (organizationId: string, entitlement: Entitlement) =>
  Effect.flatMap(WithheldEntitlements, (ref) =>
    Ref.update(
      ref,
      (keys) => new Set([...keys, grantKey(organizationId, entitlement)])
    )
  );

export const TestBilling = Layer.effect(
  Billing,
  Effect.gen(function* () {
    const waitlisted = yield* WaitlistedWorkspaces;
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
      hasAccess: (customer) =>
        Effect.map(Ref.get(waitlisted), (ids) => !ids.has(customer.id)),
      register: () => Effect.void,
      track: () => Effect.void,
      account: () =>
        Effect.fail(new BillingUnavailable({ reason: "Billing is off" })),
    });
  })
).pipe(
  Layer.provideMerge(
    Layer.mergeAll(
      Layer.effect(
        WaitlistedWorkspaces,
        Ref.make<ReadonlySet<string>>(new Set())
      ),
      Layer.effect(UserEntitlements, Ref.make<ReadonlySet<string>>(new Set())),
      Layer.effect(
        WithheldEntitlements,
        Ref.make<ReadonlySet<string>>(new Set())
      )
    )
  )
);
