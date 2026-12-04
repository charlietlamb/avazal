import { Context, Effect, Layer, Stream, SubscriptionRef } from "effect";

export class DatabaseActivity extends Context.Tag(
  "@avazal/db-client/DatabaseActivity"
)<DatabaseActivity, SubscriptionRef.SubscriptionRef<number>>() {}

export const DatabaseActivityLive = Layer.effect(
  DatabaseActivity,
  SubscriptionRef.make(0)
);

export const queriesSoFar = Effect.flatMap(
  DatabaseActivity,
  SubscriptionRef.get
);

export const queryAfter = (seen: number) =>
  Effect.flatMap(DatabaseActivity, (activity) =>
    activity.changes.pipe(
      Stream.filter((count) => count !== seen),
      Stream.take(1),
      Stream.runDrain
    )
  );
