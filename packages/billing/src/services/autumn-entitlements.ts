import type { Entitlement } from "@avazal/schema/billing";
import {
  type HttpClient,
  HttpClientRequest,
  HttpClientResponse,
} from "@effect/platform";
import { Cache, Data, Duration, Effect, Exit, Fiber, Schema } from "effect";
import type { BillingCustomer } from "../ports/billing";

const AutumnCheck = Schema.Struct({ allowed: Schema.Boolean });
const AutumnEntity = Schema.Struct({ id: Schema.String });
const AutumnError = Schema.Struct({ code: Schema.String });

interface EntitlementKey {
  readonly customerId: string;
  readonly entitlement: Entitlement;
  readonly entityId: string | undefined;
}

export const makeAutumnEntitlements = (http: HttpClient.HttpClient) =>
  Effect.gen(function* () {
    const post = (path: string, body: unknown) =>
      HttpClientRequest.post(path).pipe(
        HttpClientRequest.bodyJson(body),
        Effect.flatMap(http.execute)
      );

    const entitlements = yield* Cache.makeWith({
      capacity: 10_000,
      lookup: ({ customerId, entityId, entitlement }: EntitlementKey) =>
        Effect.gen(function* () {
          if (entityId !== undefined) {
            const entity = yield* http
              .get(
                `/v1/customers/${encodeURIComponent(customerId)}/entities/${encodeURIComponent(entityId)}`
              )
              .pipe(
                Effect.flatMap((response) =>
                  HttpClientResponse.schemaBodyJson(AutumnEntity)(response)
                ),
                Effect.map((entity) => entity.id === entityId),
                Effect.catchTag("ResponseError", (error) => {
                  if (error.response.status !== 404) {
                    return Effect.fail(error);
                  }
                  return HttpClientResponse.schemaBodyJson(AutumnError)(
                    error.response
                  ).pipe(
                    Effect.flatMap(({ code }) =>
                      code === "entity_not_found"
                        ? Effect.succeed(false)
                        : Effect.fail(error)
                    )
                  );
                })
              );
            if (!entity) {
              return false;
            }
          }
          const response = yield* post("/v1/check", {
            customer_id: customerId,
            entity_id: entityId,
            feature_id: entitlement,
          });
          const { allowed } =
            yield* HttpClientResponse.schemaBodyJson(AutumnCheck)(response);
          return allowed;
        }).pipe(Effect.scoped, Effect.timeout("2500 millis")),
      timeToLive: (exit) =>
        Exit.isFailure(exit) ? Duration.zero : Duration.minutes(1),
    });

    const check = (
      customer: BillingCustomer,
      entitlement: Entitlement,
      entityId?: string
    ) =>
      entitlements
        .get(Data.struct({ customerId: customer.id, entityId, entitlement }))
        .pipe(
          Effect.forkDaemon,
          Effect.flatMap(Fiber.join),
          Effect.catchAll((error) =>
            Effect.logWarning("entitlement check failed").pipe(
              Effect.annotateLogs({ error: error._tag }),
              Effect.as(false)
            )
          )
        );

    return (customer: BillingCustomer, entitlement: Entitlement) =>
      Effect.gen(function* () {
        if (yield* check(customer, entitlement)) {
          return true;
        }
        return customer.entityId === undefined
          ? false
          : yield* check(customer, entitlement, customer.entityId);
      }).pipe(
        Effect.withSpan("Billing.entitled"),
        Effect.annotateLogs({
          organizationId: customer.id,
          entityId: customer.entityId,
          entitlement,
        })
      );
  });
