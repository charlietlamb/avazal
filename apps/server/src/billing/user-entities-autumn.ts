import {
  AutumnConfig,
  autumnClient,
} from "@avazal/billing/services/autumn-config";
import {
  HttpClient,
  HttpClientRequest,
  HttpClientResponse,
} from "@effect/platform";
import { Context, Effect, Layer, Option } from "effect";
import {
  AutumnEntity,
  AutumnEntityError,
  EntityFeature,
  type EntityMember,
  EntityPlans,
  UserEntitiesFailed,
} from "./user-entities-schema";

export class UserEntityAutumn extends Context.Tag(
  "@avazal/server/UserEntityAutumn"
)<
  UserEntityAutumn,
  {
    readonly validateFeature: (
      featureId: string
    ) => Effect.Effect<void, UserEntitiesFailed>;
    readonly exists: (
      customerId: string,
      entityId: string
    ) => Effect.Effect<boolean, UserEntitiesFailed>;
    readonly create: (
      customerId: string,
      entity: EntityMember,
      featureId: string
    ) => Effect.Effect<void, UserEntitiesFailed>;
  }
>() {}

export const UserEntityAutumnLive = Layer.effect(
  UserEntityAutumn,
  Effect.gen(function* () {
    const config = yield* AutumnConfig;
    const client = yield* HttpClient.HttpClient;
    if (Option.isNone(config.secretKey)) {
      return yield* new UserEntitiesFailed({
        reason: "AUTUMN_SECRET_KEY is required, including for dry runs",
      });
    }
    const http = autumnClient(client, config.apiUrl, config.secretKey.value);
    const bounded = <A, E>(operation: string, effect: Effect.Effect<A, E>) =>
      effect.pipe(
        Effect.scoped,
        Effect.timeout("10 seconds"),
        Effect.mapError(
          () =>
            new UserEntitiesFailed({
              reason: `${operation} failed or timed out; inspect Autumn before rerunning`,
            })
        )
      );
    const post = (path: string, body: unknown) =>
      HttpClientRequest.post(path).pipe(
        HttpClientRequest.setHeader("x-api-version", "2.6.0"),
        HttpClientRequest.bodyJson(body),
        Effect.flatMap(http.execute)
      );
    const entityPath = (customerId: string) =>
      `/v1/customers/${encodeURIComponent(customerId)}/entities`;
    const exists = Effect.fn("UserEntityAutumn.exists")(
      (customerId: string, entityId: string) =>
        bounded(
          "Entity lookup",
          http
            .get(`${entityPath(customerId)}/${encodeURIComponent(entityId)}`)
            .pipe(
              Effect.flatMap(HttpClientResponse.schemaBodyJson(AutumnEntity)),
              Effect.flatMap((entity) =>
                entity.id === entityId
                  ? Effect.succeed(true)
                  : Effect.fail("Unexpected entity ID")
              ),
              Effect.catchTag("ResponseError", (error) => {
                if (error.response.status !== 404) {
                  return Effect.fail(error);
                }
                return HttpClientResponse.schemaBodyJson(AutumnEntityError)(
                  error.response
                ).pipe(
                  Effect.flatMap((body) =>
                    body.code === "entity_not_found"
                      ? Effect.succeed(false)
                      : Effect.fail("Not an entity-not-found response")
                  )
                );
              })
            )
        )
    );
    return {
      exists,
      validateFeature: Effect.fn("UserEntityAutumn.validateFeature")(
        (featureId: string) =>
          bounded(
            "Unpriced entity feature validation",
            Effect.gen(function* () {
              const feature = yield* post("/v1/features.get", {
                feature_id: featureId,
              }).pipe(
                Effect.flatMap(HttpClientResponse.schemaBodyJson(EntityFeature))
              );
              if (
                feature.id !== featureId ||
                feature.type !== "metered" ||
                feature.consumable
              ) {
                return yield* Effect.fail(
                  "Feature must be metered and non-consumable"
                );
              }
              const plans = yield* post("/v1/plans.list", {
                include_archived: true,
                all_versions: true,
              }).pipe(
                Effect.flatMap(HttpClientResponse.schemaBodyJson(EntityPlans))
              );
              if (
                plans.list.some((plan) =>
                  plan.items.some(
                    (item) =>
                      item.feature_id === featureId && item.price !== null
                  )
                )
              ) {
                return yield* Effect.fail(
                  "Entity feature has pricing; choose an unpriced users feature"
                );
              }
            })
          )
      ),
      create: Effect.fn("UserEntityAutumn.create")(
        (customerId: string, entity: EntityMember, featureId: string) =>
          bounded(
            "Entity creation",
            HttpClientRequest.post(entityPath(customerId)).pipe(
              HttpClientRequest.bodyJson({
                id: entity.id,
                name: entity.name,
                feature_id: featureId,
              }),
              Effect.flatMap(http.execute),
              Effect.flatMap(HttpClientResponse.schemaBodyJson(AutumnEntity)),
              Effect.flatMap((created) =>
                created.id === entity.id && created.feature_id === featureId
                  ? Effect.void
                  : Effect.fail("Unexpected created entity")
              )
            )
          )
      ),
    };
  })
);
