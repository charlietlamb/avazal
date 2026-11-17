import { Billing, BillingUnavailable } from "@avazal/billing/ports/billing";
import type { Entitlement } from "@avazal/schema/billing";
import { Context, Effect, Layer, Ref } from "effect";

class CancelledWorkspaces extends Context.Tag(
  "@avazal/server/tests/CancelledWorkspaces"
)<CancelledWorkspaces, Ref.Ref<readonly string[]>>() {}

export const cancelledWorkspaces = Effect.flatMap(CancelledWorkspaces, Ref.get);

class WaitlistedWorkspaces extends Context.Tag(
  "@avazal/server/tests/WaitlistedWorkspaces"
)<WaitlistedWorkspaces, Ref.Ref<ReadonlySet<string>>>() {}

class EntitledWorkspaces extends Context.Tag(
  "@avazal/server/tests/EntitledWorkspaces"
)<EntitledWorkspaces, Ref.Ref<ReadonlySet<string>>>() {}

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

export const entitle = (organizationId: string, entitlement: Entitlement) =>
  Effect.flatMap(EntitledWorkspaces, (ref) =>
    Ref.update(
      ref,
      (keys) => new Set([...keys, grantKey(organizationId, entitlement)])
    )
  );

export const TestBilling = Layer.effect(
  Billing,
  Effect.gen(function* () {
    const waitlisted = yield* WaitlistedWorkspaces;
    const entitledKeys = yield* EntitledWorkspaces;
    const cancelled = yield* CancelledWorkspaces;
    return Billing.of({
      cancel: (customer) =>
        Ref.update(cancelled, (ids) => [...ids, customer.id]),
      entitled: (customer, entitlement) =>
        Effect.map(Ref.get(entitledKeys), (keys) =>
          keys.has(grantKey(customer.id, entitlement))
        ),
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
      Layer.effect(CancelledWorkspaces, Ref.make<readonly string[]>([])),
      Layer.effect(
        WaitlistedWorkspaces,
        Ref.make<ReadonlySet<string>>(new Set())
      ),
      Layer.effect(EntitledWorkspaces, Ref.make<ReadonlySet<string>>(new Set()))
    )
  )
);
