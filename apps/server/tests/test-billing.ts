import { Billing, BillingUnavailable } from "@avazal/billing/billing";
import { Context, Effect, Layer, Ref } from "effect";

export class WaitlistedWorkspaces extends Context.Tag(
  "@avazal/server/tests/WaitlistedWorkspaces"
)<WaitlistedWorkspaces, Ref.Ref<ReadonlySet<string>>>() {}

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

export const TestBilling = Layer.effect(
  Billing,
  Effect.map(WaitlistedWorkspaces, (waitlisted) =>
    Billing.of({
      hasAccess: (customer) =>
        Effect.map(Ref.get(waitlisted), (ids) => !ids.has(customer.id)),
      register: () => Effect.void,
      track: () => Effect.void,
      account: () =>
        Effect.fail(new BillingUnavailable({ reason: "Billing is off" })),
    })
  )
).pipe(
  Layer.provideMerge(
    Layer.effect(WaitlistedWorkspaces, Ref.make<ReadonlySet<string>>(new Set()))
  )
);
