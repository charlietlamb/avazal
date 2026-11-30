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
  Clock,
  Data,
  Duration,
  Effect,
  Exit,
  Fiber,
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
  billingOff,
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
const GRANT_REVALIDATE_AFTER = Duration.minutes(5);
const GRANTED_TTL = Duration.hours(1);
const PENDING_TTL = Duration.seconds(15);
const FAILED_TTL = Duration.seconds(30);
const ENTITLEMENT_TTL = Duration.minutes(1);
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
      /* Autumn keeps no running balance for unlimited features. */
      return balance === undefined || balance.unlimited
        ? { feature, used: total[feature]?.sum ?? 0, limit: null }
        : { feature, used: balance.usage, limit: balance.included_usage };
    }),
  };
};

export const grantsAccess = (customer: AutumnCustomer) =>
  customer.products.some(({ status }) => ACCESS_STATUSES.has(status)) ||
  Object.keys(customer.features).length > 0;

const outlivingCaller = <A, E>(lookup: Effect.Effect<A, E>) =>
  Effect.flatMap(Effect.forkDaemon(lookup), Fiber.join);

const accessTtl = (exit: Exit.Exit<boolean, unknown>) => {
  if (Exit.isFailure(exit)) {
    return FAILED_TTL;
  }
  return exit.value ? GRANTED_TTL : PENDING_TTL;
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

    const access = yield* Cache.makeWith({
      capacity: ACCESS_CACHE_CAPACITY,
      lookup: (id: string) =>
        getOrCreate({ id }).pipe(Effect.map(grantsAccess)),
      timeToLive: accessTtl,
    });

    const revalidate = (id: string) =>
      Effect.all([access.entryStats(id), Clock.currentTimeMillis]).pipe(
        Effect.flatMap(([stats, now]) =>
          Option.exists(
            stats,
            ({ loadedMillis }) =>
              now - loadedMillis >= Duration.toMillis(GRANT_REVALIDATE_AFTER)
          )
            ? Effect.forkDaemon(
                access
                  .refresh(id)
                  .pipe(Effect.catchAll(() => access.set(id, true)))
              )
            : Effect.void
        )
      );

    const hasAccess = (customer: BillingCustomer) =>
      outlivingCaller(access.get(customer.id)).pipe(
        Effect.tap((granted) =>
          granted ? revalidate(customer.id) : Effect.void
        ),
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
        post(
          "/v1/check",
          { customer_id: customerId, feature_id: entitlement },
          HttpClientResponse.schemaBodyJson(AutumnCheck)
        ).pipe(Effect.map(({ allowed }) => allowed)),
      timeToLive: (exit) =>
        Exit.isFailure(exit) ? Duration.zero : ENTITLEMENT_TTL,
    });

    const entitled = (customer: BillingCustomer, entitlement: Entitlement) =>
      outlivingCaller(
        entitlements.get(Data.struct({ customerId: customer.id, entitlement }))
      ).pipe(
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
