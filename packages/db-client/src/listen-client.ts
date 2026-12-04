import { Duration, Effect, Ref, Schedule, SubscriptionRef } from "effect";
import type { Client } from "pg";

const PING_INTERVAL = Duration.seconds(30);
const QUERY_TIMEOUT = Duration.seconds(10);

export const listenOn = (client: Client, channels: readonly string[]) =>
  Effect.tryPromise(async () => {
    for (const channel of channels) {
      await client.query(`LISTEN ${channel}`);
    }
  }).pipe(Effect.timeout(QUERY_TIMEOUT));

export const pingWhileActive = (
  client: Client,
  activity: SubscriptionRef.SubscriptionRef<number>
) =>
  Effect.gen(function* () {
    const seen = yield* Ref.make(yield* SubscriptionRef.get(activity));
    yield* Effect.gen(function* () {
      const now = yield* SubscriptionRef.get(activity);
      if (now !== (yield* Ref.getAndSet(seen, now))) {
        yield* Effect.tryPromise(() => client.query("SELECT 1")).pipe(
          Effect.timeout(QUERY_TIMEOUT)
        );
      }
    }).pipe(Effect.repeat(Schedule.spaced(PING_INTERVAL)));
  });
