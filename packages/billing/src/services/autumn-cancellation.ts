import {
  type HttpClient,
  HttpClientRequest,
  HttpClientResponse,
} from "@effect/platform";
import { Effect, Schema } from "effect";
import { type BillingCustomer, BillingUnavailable } from "../ports/billing";

export const cancelCustomer = (
  http: HttpClient.HttpClient,
  customer: BillingCustomer
) =>
  HttpClientRequest.post("/v1/customers.delete").pipe(
    HttpClientRequest.setHeader("x-api-version", "2.6.0"),
    HttpClientRequest.bodyJson({
      customer_id: customer.id,
      delete_in_stripe: true,
    }),
    Effect.flatMap(http.execute),
    Effect.flatMap(
      HttpClientResponse.schemaBodyJson(
        Schema.Struct({ success: Schema.Literal(true) })
      )
    ),
    Effect.asVoid,
    Effect.catchIf(
      (error) =>
        error._tag === "ResponseError" && error.response.status === 404,
      () => Effect.void
    ),
    Effect.mapError((error) => new BillingUnavailable({ reason: error._tag })),
    Effect.scoped,
    Effect.withSpan("Billing.cancel"),
    Effect.annotateLogs({ organizationId: customer.id })
  );
