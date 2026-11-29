import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "./principal";
import { WorkspaceFeature } from "./workspace-features";

export const UsageFeature = Schema.Literal(
  "emails",
  "classifications",
  "drafts",
  "agent_runs"
);
export type UsageFeature = typeof UsageFeature.Type;

export const USAGE_FEATURES = UsageFeature.pipe(
  Schema.pickLiteral("emails", "classifications", "drafts")
).literals;

export const Entitlement = Schema.Union(
  Schema.Literal("change_requests", "agent_runs"),
  WorkspaceFeature
);
export type Entitlement = typeof Entitlement.Type;

export const FeatureUsage = Schema.Struct({
  feature: UsageFeature,
  used: Schema.Number,
  limit: Schema.NullOr(Schema.Number),
});
export type FeatureUsage = typeof FeatureUsage.Type;

export const BillingPlan = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
});
export type BillingPlan = typeof BillingPlan.Type;

export const BillingAccount = Schema.Struct({
  plan: Schema.NullOr(BillingPlan),
  usage: Schema.Array(FeatureUsage),
});
export type BillingAccount = typeof BillingAccount.Type;

export class BillingApi extends HttpApiGroup.make("billing")
  .add(
    HttpApiEndpoint.get("account", "/v1/billing")
      .addSuccess(BillingAccount)
      .addError(HttpApiError.ServiceUnavailable)
      .addError(HttpApiError.Forbidden)
  )
  .add(HttpApiEndpoint.get("access", "/v1/access"))
  .middleware(Authentication) {}
