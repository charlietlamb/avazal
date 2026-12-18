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
import { Duration, Effect, Layer, Option, Schedule, Schema } from "effect";
import {
  Billing,
  type BillingCustomer,
  BillingUnavailable,
  billingOff,
} from "../ports/billing";
import { AutumnConfig, autumnClient } from "./autumn-config";
import { makeAutumnEntitlements } from "./autumn-entitlements";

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

const AutumnTotals = Schema.Struct({
  total: Schema.Record({
    key: Schema.String,
    value: Schema.Struct({ sum: Schema.Number }),
  }),
});
type AutumnTotals = typeof AutumnTotals.Type;

const USAGE_RANGE = "30d";

const AUTUMN_TIMEOUT = Duration.millis(2500);

const TRACK_RETRY = Schedule.exponential("200 millis").pipe(
  Schedule.compose(Schedule.recurs(2))
);

export const accountOf = (
  customer: AutumnCustomer,
  { total }: AutumnTotals
): BillingAccount => {
  const active = customer.products.find(({ status }) => status === "active");
  return {
    plan: active ? { id: active.id, name: active.name } : null,
    usage: USAGE_FEATURES.map((feature) => {
      const balance = customer.features[feature];
      return balance === undefined || balance.unlimited
        ? { feature, used: total[feature]?.sum ?? 0, limit: null }
        : { feature, used: balance.usage, limit: balance.included_usage };
    }),
  };
};

export const AutumnBillingLive = Layer.effect(
  Billing,
  Effect.gen(function* () {
    const config = yield* AutumnConfig;
    if (Option.isNone(config.secretKey)) {
      yield* Effect.logWarning(
        "Autumn is not configured, usage is not tracked"
      );
      return billingOff("Autumn is not configured");
    }
    const http = autumnClient(
      yield* HttpClient.HttpClient,
      config.apiUrl,
      config.secretKey.value
    );

    const post = <A, E>(
      path: string,
      body: unknown,
      read: (
        response: HttpClientResponse.HttpClientResponse
      ) => Effect.Effect<A, E>
    ) =>
      HttpClientRequest.post(path).pipe(
        HttpClientRequest.bodyJson(body),
        Effect.flatMap(http.execute),
        Effect.flatMap(read),
        Effect.scoped,
        Effect.timeout(AUTUMN_TIMEOUT)
      );

    const getOrCreate = (customer: BillingCustomer) =>
      post(
        "/v1/customers",
        { id: customer.id, name: customer.name, email: customer.email },
        HttpClientResponse.schemaBodyJson(AutumnCustomer)
      );

    const totals = (customer: BillingCustomer) =>
      post(
        "/v1/events.aggregate",
        {
          customer_id: customer.id,
          feature_id: USAGE_FEATURES,
          range: USAGE_RANGE,
        },
        HttpClientResponse.schemaBodyJson(AutumnTotals)
      );

    const track = (customer: BillingCustomer, feature: UsageFeature) =>
      post(
        "/v1/track",
        {
          customer_id: customer.id,
          customer_data: customer.name ? { name: customer.name } : undefined,
          feature_id: feature,
          value: 1,
        },
        () => Effect.void
      ).pipe(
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
      Effect.all([getOrCreate(customer), totals(customer)], {
        concurrency: "unbounded",
      }).pipe(
        Effect.map(([found, usage]) => accountOf(found, usage)),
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

    const entitled = yield* makeAutumnEntitlements(http);

    const register = (customer: BillingCustomer) =>
      getOrCreate(customer).pipe(
        Effect.asVoid,
        Effect.catchAll((error) =>
          Effect.logWarning("billing customer not registered").pipe(
            Effect.annotateLogs({ error: error._tag })
          )
        ),
        Effect.withSpan("Billing.register"),
        Effect.annotateLogs({ organizationId: customer.id })
      );

    return Billing.of({ track, account, entitled, register });
  })
);
