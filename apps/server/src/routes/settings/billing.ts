import { Billing } from "@avazal/billing/ports/billing";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { HttpApiBuilder, HttpApiError } from "@effect/platform";
import { Effect } from "effect";
import { requirePermission } from "../../http/permit";

export const BillingApiLive = HttpApiBuilder.group(
  AvazalApi,
  "billing",
  (handlers) =>
    Effect.gen(function* () {
      const billing = yield* Billing;

      return handlers
        .handle("account", () =>
          requirePermission({ billing: ["read"] }).pipe(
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
