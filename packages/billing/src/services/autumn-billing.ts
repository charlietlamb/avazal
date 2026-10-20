import {
  type BillingAccount,
  USAGE_FEATURES,
  type UsageFeature,
} from "@avazal/schema/billing";
import {
  HttpClient,
  HttpClientRequest,
  HttpClientResponse,
} from "@effect/platform";
import { Effect, Layer, Option, Redacted, Schedule, Schema } from "effect";
import {
  Billing,
  type BillingCustomer,
  BillingUnavailable,
} from "../ports/billing";
import { AutumnConfig } from "./autumn-config";

const AutumnFeature = Schema.Struct({
  unlimited: Schema.Boolean,
  usage: Schema.Number,
  included_usage: Schema.Number,
});

const AutumnCustomer = Schema.Struct({
  products: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      name: Schema.String,
      status: Schema.String,
    })
  ),
  features: Schema.Record({ key: Schema.String, value: AutumnFeature }),
});
type AutumnCustomer = typeof AutumnCustomer.Type;

const TRACK_RETRY = Schedule.exponential("200 millis").pipe(
  Schedule.compose(Schedule.recurs(2))
);

export const accountOf = (customer: AutumnCustomer): BillingAccount => {
  const active = customer.products.find(({ status }) => status === "active");
  return {
    plan: active ? { id: active.id, name: active.name } : null,
    usage: USAGE_FEATURES.map((feature) => {
      const balance = customer.features[feature];
      return {
        feature,
        used: balance?.usage ?? 0,
        limit:
          balance === undefined || balance.unlimited
            ? null
            : balance.included_usage,
      };
    }),
  };
};

const unconfigured = Billing.of({
  track: () => Effect.void,
  account: () =>
    Effect.fail(new BillingUnavailable({ reason: "Autumn is not configured" })),
});

export const AutumnBillingLive = Layer.effect(
  Billing,
  Effect.gen(function* () {
    const config = yield* AutumnConfig;
    if (Option.isNone(config.secretKey)) {
      yield* Effect.logWarning(
        "Autumn is not configured, usage is not tracked"
      );
      return unconfigured;
    }
    const secretKey = config.secretKey.value;
    const http = (yield* HttpClient.HttpClient).pipe(
      HttpClient.mapRequest((request) =>
        request.pipe(
          HttpClientRequest.prependUrl(config.apiUrl),
          HttpClientRequest.bearerToken(Redacted.value(secretKey))
        )
      ),
      HttpClient.filterStatusOk
    );

    const getOrCreate = (customer: BillingCustomer) =>
      HttpClientRequest.post("/v1/customers").pipe(
        HttpClientRequest.bodyJson({ id: customer.id, name: customer.name }),
        Effect.flatMap(http.execute),
        Effect.flatMap(HttpClientResponse.schemaBodyJson(AutumnCustomer)),
        Effect.scoped
      );

    const track = (customer: BillingCustomer, feature: UsageFeature) =>
      HttpClientRequest.post("/v1/track").pipe(
        HttpClientRequest.bodyJson({
          customer_id: customer.id,
          customer_data: customer.name ? { name: customer.name } : undefined,
          feature_id: feature,
          value: 1,
        }),
        Effect.flatMap(http.execute),
        Effect.scoped,
        Effect.retry(TRACK_RETRY),
        Effect.catchAll((error) =>
          Effect.logWarning("usage not tracked").pipe(
            Effect.annotateLogs({ error: error._tag })
          )
        ),
        Effect.withSpan("Billing.track"),
        Effect.annotateLogs({ organizationId: customer.id, feature }),
        Effect.forkDaemon,
        Effect.asVoid
      );

    const account = (customer: BillingCustomer) =>
      getOrCreate(customer).pipe(
        Effect.map(accountOf),
        Effect.catchAll((error) =>
          Effect.logWarning("billing account unavailable").pipe(
            Effect.annotateLogs({ error: error._tag }),
            Effect.zipRight(
              Effect.fail(new BillingUnavailable({ reason: error._tag }))
            )
          )
        ),
        Effect.withSpan("Billing.account"),
        Effect.annotateLogs({ organizationId: customer.id })
      );

    return Billing.of({ track, account });
  })
);
