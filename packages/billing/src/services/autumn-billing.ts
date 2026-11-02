import {
  type BillingAccount,
  type Entitlement,
  USAGE_FEATURES,
  type UsageFeature,
} from "@avazal/schema/billing";
import {
  HttpClient,
  HttpClientRequest,
  HttpClientResponse,
} from "@effect/platform";
import {
  Cache,
  Data,
  Duration,
  Effect,
  Exit,
  Layer,
  Option,
  Redacted,
  Schedule,
  Schema,
} from "effect";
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

const AutumnTotals = Schema.Struct({
  total: Schema.Record({
    key: Schema.String,
    value: Schema.Struct({ sum: Schema.Number }),
  }),
});
type AutumnTotals = typeof AutumnTotals.Type;

const AutumnCheck = Schema.Struct({ allowed: Schema.Boolean });

interface EntitlementKey {
  readonly customerId: string;
  readonly entitlement: Entitlement;
}

const USAGE_RANGE = "30d";

const ACCESS_STATUSES: ReadonlySet<string> = new Set(["active", "trialing"]);
const ACCESS_CACHE_CAPACITY = 10_000;
const GRANTED_TTL = Duration.minutes(5);
const PENDING_TTL = Duration.seconds(15);
const ENTITLEMENT_TTL = Duration.minutes(1);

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
      // Autumn keeps no running balance for unlimited features, so their usage comes from event totals.
      return balance === undefined || balance.unlimited
        ? { feature, used: total[feature]?.sum ?? 0, limit: null }
        : { feature, used: balance.usage, limit: balance.included_usage };
    }),
  };
};

export const grantsAccess = (customer: AutumnCustomer) =>
  customer.products.some(({ status }) => ACCESS_STATUSES.has(status)) ||
  Object.keys(customer.features).length > 0;

const accessTtl = (exit: Exit.Exit<boolean, unknown>) => {
  if (Exit.isFailure(exit)) {
    return Duration.zero;
  }
  return exit.value ? GRANTED_TTL : PENDING_TTL;
};

const unconfigured = Billing.of({
  entitled: () => Effect.succeed(false),
  hasAccess: () => Effect.succeed(true),
  register: () => Effect.void,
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
        HttpClientRequest.bodyJson({
          id: customer.id,
          name: customer.name,
          email: customer.email,
        }),
        Effect.flatMap(http.execute),
        Effect.flatMap(HttpClientResponse.schemaBodyJson(AutumnCustomer)),
        Effect.scoped
      );

    const totals = (customer: BillingCustomer) =>
      HttpClientRequest.post("/v1/events.aggregate").pipe(
        HttpClientRequest.bodyJson({
          customer_id: customer.id,
          feature_id: USAGE_FEATURES,
          range: USAGE_RANGE,
        }),
        Effect.flatMap(http.execute),
        Effect.flatMap(HttpClientResponse.schemaBodyJson(AutumnTotals)),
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

    const access = yield* Cache.makeWith({
      capacity: ACCESS_CACHE_CAPACITY,
      lookup: (id: string) =>
        getOrCreate({ id }).pipe(Effect.map(grantsAccess)),
      timeToLive: accessTtl,
    });

    const hasAccess = (customer: BillingCustomer) =>
      access.get(customer.id).pipe(
        Effect.catchAll((error) =>
          Effect.logWarning(
            "access check failed, letting the request through"
          ).pipe(Effect.annotateLogs({ error: error._tag }), Effect.as(true))
        ),
        Effect.withSpan("Billing.hasAccess"),
        Effect.annotateLogs({ organizationId: customer.id })
      );

    const entitlements = yield* Cache.makeWith({
      capacity: ACCESS_CACHE_CAPACITY,
      lookup: ({ customerId, entitlement }: EntitlementKey) =>
        HttpClientRequest.post("/v1/check").pipe(
          HttpClientRequest.bodyJson({
            customer_id: customerId,
            feature_id: entitlement,
          }),
          Effect.flatMap(http.execute),
          Effect.flatMap(HttpClientResponse.schemaBodyJson(AutumnCheck)),
          Effect.scoped,
          Effect.map(({ allowed }) => allowed)
        ),
      timeToLive: (exit) =>
        Exit.isFailure(exit) ? Duration.zero : ENTITLEMENT_TTL,
    });

    const entitled = (customer: BillingCustomer, entitlement: Entitlement) =>
      entitlements
        .get(Data.struct({ customerId: customer.id, entitlement }))
        .pipe(
          Effect.catchAll((error) =>
            Effect.logWarning("entitlement check failed").pipe(
              Effect.annotateLogs({ error: error._tag }),
              Effect.as(false)
            )
          ),
          Effect.withSpan("Billing.entitled"),
          Effect.annotateLogs({ organizationId: customer.id, entitlement })
        );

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

    return Billing.of({ track, account, entitled, hasAccess, register });
  })
);
