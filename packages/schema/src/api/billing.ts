import { HttpApiEndpoint, HttpApiGroup } from "@effect/platform";
import { Authentication } from "./authentication";

export class BillingApi extends HttpApiGroup.make("billing")
  .add(HttpApiEndpoint.get("access", "/v1/access"))
  .middleware(Authentication) {}
