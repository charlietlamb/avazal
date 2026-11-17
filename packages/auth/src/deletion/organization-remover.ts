import type { BillingUnavailable } from "@avazal/billing/ports/billing";
import type { HttpApiError } from "@effect/platform";
import { Context, type Effect } from "effect";

export class OrganizationRemover extends Context.Tag(
  "@avazal/auth/OrganizationRemover"
)<
  OrganizationRemover,
  {
    readonly remove: (
      id: string
    ) => Effect.Effect<void, BillingUnavailable | HttpApiError.NotFound>;
  }
>() {}
