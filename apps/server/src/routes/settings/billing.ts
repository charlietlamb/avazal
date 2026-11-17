import { Billing } from "@avazal/billing/ports/billing";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder, HttpApiError } from "@effect/platform";
import { Effect } from "effect";

export const BillingApiLive = HttpApiBuilder.group(
  AvazalApi,
  "billing",
  (handlers) =>
    Effect.gen(function* () {
      const billing = yield* Billing;

      return handlers
        .handle("account", () =>
          CurrentMember.pipe(
            Effect.flatMap((member) =>
              billing.account({ id: member.organizationId })
            ),
            Effect.catchTag(
              "BillingUnavailable",
              () => new HttpApiError.ServiceUnavailable()
            ),
            Effect.withSpan("BillingApi.account")
          )
        )
        .handle("access", () =>
          Effect.void.pipe(Effect.withSpan("BillingApi.access"))
        );
    })
);
