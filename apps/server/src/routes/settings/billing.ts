import { Billing } from "@avazal/billing/billing";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiError } from "@effect/platform";
import { Effect } from "effect";

export const billingAccount = () =>
  Effect.gen(function* () {
    const session = yield* CurrentMember;
    return yield* (yield* Billing).account({ id: session.organizationId });
  }).pipe(
    Effect.catchTag(
      "BillingUnavailable",
      () => new HttpApiError.ServiceUnavailable()
    ),
    Effect.withSpan("BillingApi.account")
  );
