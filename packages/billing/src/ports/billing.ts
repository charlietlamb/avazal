import type {
  BillingAccount,
  Entitlement,
  UsageFeature,
} from "@avazal/schema/billing";
import { Context, Effect, Layer, Schema } from "effect";

export class BillingUnavailable extends Schema.TaggedError<BillingUnavailable>()(
  "BillingUnavailable",
  { reason: Schema.String }
) {}

export interface BillingCustomer {
  readonly email?: string;
  readonly id: string;
  readonly name?: string;
}

export interface BillingShape {
  readonly account: (
    customer: BillingCustomer
  ) => Effect.Effect<BillingAccount, BillingUnavailable>;
  readonly cancel: (
    customer: BillingCustomer
  ) => Effect.Effect<void, BillingUnavailable>;
  readonly entitled: (
    customer: BillingCustomer,
    entitlement: Entitlement
  ) => Effect.Effect<boolean>;
  readonly hasAccess: (customer: BillingCustomer) => Effect.Effect<boolean>;
  readonly register: (customer: BillingCustomer) => Effect.Effect<void>;
  readonly track: (
    customer: BillingCustomer,
    feature: UsageFeature
  ) => Effect.Effect<void>;
}

export class Billing extends Context.Tag("@avazal/billing/Billing")<
  Billing,
  BillingShape
>() {}

export const billingOff = (reason: string) =>
  Billing.of({
    cancel: () => Effect.void,
    entitled: () => Effect.succeed(false),
    hasAccess: () => Effect.succeed(true),
    register: () => Effect.void,
    track: () => Effect.void,
    account: () => Effect.fail(new BillingUnavailable({ reason })),
  });

export const BillingOff = Layer.succeed(Billing, billingOff("Billing is off"));
