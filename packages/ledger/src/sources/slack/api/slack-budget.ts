import {
  Clock,
  Config,
  Context,
  Duration,
  Effect,
  Layer,
  Schedule,
} from "effect";
import { SlackApi, type SlackFailure } from "./slack-api";

const MAX_RATE_LIMIT_RETRIES = 5;
const HISTORY_METHODS = new Set([
  "conversations.history",
  "conversations.replies",
]);

const SlackTier = Config.literal(
  "tier1",
  "tier3"
)("SLACK_TIER").pipe(Config.withDefault("tier1" as const));

export class SlackLimits extends Context.Tag("@avazal/ledger/SlackLimits")<
  SlackLimits,
  {
    readonly historyPageSize: number;
    readonly historySpacing: Duration.Duration;
  }
>() {}

export const SlackLimitsLive = Layer.effect(
  SlackLimits,
  Effect.map(SlackTier, (tier) =>
    tier === "tier1"
      ? { historyPageSize: 15, historySpacing: Duration.minutes(1) }
      : { historyPageSize: 200, historySpacing: Duration.millis(1200) }
  )
);

const isRateLimited = (failure: SlackFailure) =>
  failure._tag === "SlackApiError" && failure.code === "ratelimited";

export const SlackBudgetLive = Layer.effect(
  SlackApi,
  Effect.gen(function* () {
    const inner = yield* SlackApi;
    const limits = yield* SlackLimits;
    const gates = new Map<
      string,
      { readonly lock: Effect.Semaphore; next: number }
    >();

    const gateOf = (key: string) => {
      const known = gates.get(key);
      if (known !== undefined) {
        return known;
      }
      const gate = { lock: Effect.unsafeMakeSemaphore(1), next: 0 };
      gates.set(key, gate);
      return gate;
    };

    const pace = (sourceId: string | undefined, method: string) => {
      if (!HISTORY_METHODS.has(method) || sourceId === undefined) {
        return Effect.void;
      }
      const gate = gateOf(`${sourceId}:${method}`);
      return gate.lock.withPermits(1)(
        Effect.gen(function* () {
          const wait = gate.next - (yield* Clock.currentTimeMillis);
          if (wait > 0) {
            yield* Effect.sleep(Duration.millis(wait));
          }
          gate.next =
            (yield* Clock.currentTimeMillis) +
            Duration.toMillis(limits.historySpacing);
        })
      );
    };

    return SlackApi.of({
      call: (request) =>
        pace(request.sourceId, request.method).pipe(
          Effect.zipRight(inner.call(request)),
          Effect.tapError((failure) =>
            isRateLimited(failure) && failure._tag === "SlackApiError"
              ? Effect.sleep(Duration.seconds(failure.retryAfterSeconds ?? 1))
              : Effect.void
          ),
          Effect.retry({
            while: isRateLimited,
            schedule: Schedule.recurs(MAX_RATE_LIMIT_RETRIES),
          })
        ),
    });
  })
);
