import type { Entitlement } from "@avazal/schema/billing";
import {
  type HttpClient,
  type HttpClientError,
  HttpClientRequest,
  HttpClientResponse,
} from "@effect/platform";
import { Cache, Data, Duration, Effect, Exit, Fiber, Schema } from "effect";
import type { BillingCustomer } from "../ports/billing";

const AutumnCheck = Schema.Struct({ allowed: Schema.Boolean });
const AutumnEntity = Schema.Struct({ id: Schema.String });
const AutumnError = Schema.Struct({ code: Schema.String });

class AutumnRejected extends Data.TaggedError("AutumnRejected")<{
  readonly path: string;
  readonly status: number;
  readonly code: string;
}> {}

const rejected = ({ request, response }: HttpClientError.ResponseError) =>
  HttpClientResponse.schemaBodyJson(AutumnError)(response).pipe(
    Effect.map(({ code }) => code),
    Effect.orElseSucceed(() => "unreadable"),
    Effect.flatMap(
      (code) =>
        new AutumnRejected({
          path: new URL(request.url).pathname,
          status: response.status,
          code,
        })
    )
  );

interface EntitlementKey {
  readonly customerId: string;
  readonly entitlement: Entitlement;
  readonly entityId: string | undefined;
}

export const makeAutumnEntitlements = (http: HttpClient.HttpClient) =>
  Effect.gen(function* () {
    const send = (request: HttpClientRequest.HttpClientRequest) =>
      http.execute(request).pipe(Effect.catchTag("ResponseError", rejected));

    const entitlements = yield* Cache.makeWith({
      capacity: 10_000,
      lookup: ({ customerId, entityId, entitlement }: EntitlementKey) =>
        Effect.gen(function* () {
          if (entityId !== undefined) {
            const entity = yield* send(
              HttpClientRequest.get(
                `/v1/customers/${encodeURIComponent(customerId)}/entities/${encodeURIComponent(entityId)}`
              )
            ).pipe(
              Effect.flatMap(HttpClientResponse.schemaBodyJson(AutumnEntity)),
              Effect.map((entity) => entity.id === entityId),
              Effect.catchTag("AutumnRejected", (error) =>
                error.status === 404 && error.code === "entity_not_found"
                  ? Effect.succeed(false)
                  : Effect.fail(error)
              )
            );
            if (!entity) {
              return false;
            }
          }
          const { allowed } = yield* HttpClientRequest.post("/v1/check").pipe(
            HttpClientRequest.bodyJson({
              customer_id: customerId,
              entity_id: entityId,
              feature_id: entitlement,
            }),
            Effect.flatMap(send),
            Effect.flatMap(HttpClientResponse.schemaBodyJson(AutumnCheck))
          );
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
              Effect.annotateLogs(
                error._tag === "AutumnRejected"
                  ? {
                      error: error._tag,
                      path: error.path,
                      status: error.status,
                      code: error.code,
                    }
                  : { error: error._tag }
              ),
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
