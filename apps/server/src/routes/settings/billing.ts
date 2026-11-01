import { Billing } from "@avazal/billing/billing";
import { HttpApiError } from "@effect/platform";
import { Effect } from "effect";
import { requirePermission } from "../../http/permit";

export const billingAccount = () =>
  Effect.gen(function* () {
    const member = yield* requirePermission({ billing: ["read"] });
    return yield* (yield* Billing).account({ id: member.organizationId });
  }).pipe(
    Effect.catchTag(
      "BillingUnavailable",
      () => new HttpApiError.ServiceUnavailable()
    ),
    Effect.withSpan("BillingApi.account")
  );

export const billingAccess = () =>
  Effect.void.pipe(Effect.withSpan("BillingApi.access"));
