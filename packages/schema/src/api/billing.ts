import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import { BillingAccount } from "../billing";
import { Authentication } from "./authentication";

export class BillingApi extends HttpApiGroup.make("billing")
  .add(
    HttpApiEndpoint.get("account", "/v1/billing")
      .addSuccess(BillingAccount)
      .addError(HttpApiError.ServiceUnavailable)
      .addError(HttpApiError.Forbidden)
  )
  .add(HttpApiEndpoint.get("access", "/v1/access"))
  .middleware(Authentication) {}
