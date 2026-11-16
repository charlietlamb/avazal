import { Database } from "@avazal/db/client";
import { chatRateBudget } from "@avazal/db/schema";
import { RateLimited } from "@avazal/schema/providers/errors";
import { and, eq, sql } from "drizzle-orm";
import { Clock, Context, Duration, Effect, Layer } from "effect";

export interface BudgetKey {
  readonly bucket: string;
  readonly provider: string;
  readonly workspaceExternalId: string;
}

export interface RateBudgetsShape {
  readonly penalize: (key: BudgetKey, until: Date) => Effect.Effect<void>;
  readonly reserve: (
    key: BudgetKey,
    interval: Duration.Duration,
    maxWait: Duration.Duration,
    burst?: number
  ) => Effect.Effect<Duration.Duration, RateLimited>;
}

export class RateBudgets extends Context.Tag("@avazal/chat/RateBudgets")<
  RateBudgets,
  RateBudgetsShape
>() {}

const keyOf = (key: BudgetKey) =>
  and(
    eq(chatRateBudget.provider, key.provider),
    eq(chatRateBudget.workspaceExternalId, key.workspaceExternalId),
    eq(chatRateBudget.bucket, key.bucket)
  );

const plusMillis = (at: Date, millis: number) =>
  new Date(at.getTime() + millis);

export const RateBudgetsLive = Layer.effect(
  RateBudgets,
  Effect.gen(function* () {
    const db = yield* Database;

    const reserve = (
      key: BudgetKey,
      interval: Duration.Duration,
      maxWait: Duration.Duration,
      burst = 1
    ) =>
      Effect.gen(function* () {
        const now = new Date(yield* Clock.currentTimeMillis);
        const step = Duration.toMillis(interval);
        const allowance = (burst - 1) * step;
        const [reserved] = yield* Effect.promise(() =>
          db
            .insert(chatRateBudget)
            .values({ ...key, nextAt: plusMillis(now, step) })
            .onConflictDoUpdate({
              target: [
                chatRateBudget.provider,
                chatRateBudget.workspaceExternalId,
                chatRateBudget.bucket,
              ],
              set: {
                nextAt: sql`greatest(${chatRateBudget.nextAt}, ${now}::timestamptz) + ${step}::integer * interval '1 millisecond'`,
              },
              setWhere: sql`${chatRateBudget.nextAt} <= ${plusMillis(now, Duration.toMillis(maxWait) + allowance)}::timestamptz`,
            })
            .returning({ nextAt: chatRateBudget.nextAt })
        );
        if (reserved !== undefined) {
          return Duration.millis(
            Math.max(
              0,
              reserved.nextAt.getTime() - step - allowance - now.getTime()
            )
          );
        }
        const [current] = yield* Effect.promise(() =>
          db
            .select({ nextAt: chatRateBudget.nextAt })
            .from(chatRateBudget)
            .where(keyOf(key))
        );
        return yield* new RateLimited({
          retryAfter: Duration.millis(
            Math.max(
              step,
              (current?.nextAt.getTime() ?? 0) - allowance - now.getTime()
            )
          ),
        });
      }).pipe(
        Effect.withSpan("RateBudgets.reserve"),
        Effect.annotateLogs({ bucket: key.bucket })
      );

    const penalize = (key: BudgetKey, until: Date) =>
      Effect.promise(() =>
        db
          .insert(chatRateBudget)
          .values({ ...key, nextAt: until })
          .onConflictDoUpdate({
            target: [
              chatRateBudget.provider,
              chatRateBudget.workspaceExternalId,
              chatRateBudget.bucket,
            ],
            set: {
              nextAt: sql`greatest(${chatRateBudget.nextAt}, ${until}::timestamptz)`,
            },
          })
      ).pipe(
        Effect.asVoid,
        Effect.withSpan("RateBudgets.penalize"),
        Effect.annotateLogs({ bucket: key.bucket })
      );

    return RateBudgets.of({ reserve, penalize });
  })
);

export const RateBudgetsUnlimited = Layer.succeed(
  RateBudgets,
  RateBudgets.of({
    reserve: () => Effect.succeed(Duration.zero),
    penalize: () => Effect.void,
  })
);
