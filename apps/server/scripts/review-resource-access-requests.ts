import { Database, DatabaseLive } from "@avazal/db/client";
import { resourceAccessRequest, user } from "@avazal/db/schema";
import { DatabaseConfigLive } from "@avazal/db-client/database-config";
import { BunRuntime } from "@effect/platform-bun";
import { asc, eq } from "drizzle-orm";
import { Console, Effect, Layer } from "effect";

const review = Effect.gen(function* () {
  const db = yield* Database;
  const rows = yield* Effect.promise(() =>
    db
      .select({
        userId: resourceAccessRequest.userId,
        email: user.email,
        sourceObjectId: resourceAccessRequest.sourceObjectId,
        createdAt: resourceAccessRequest.createdAt,
      })
      .from(resourceAccessRequest)
      .innerJoin(user, eq(user.id, resourceAccessRequest.userId))
      .orderBy(
        asc(resourceAccessRequest.createdAt),
        asc(resourceAccessRequest.userId),
        asc(resourceAccessRequest.sourceObjectId)
      )
  );
  for (const row of rows) {
    yield* Console.log(JSON.stringify(row));
  }
});

BunRuntime.runMain(
  review.pipe(
    Effect.provide(DatabaseLive.pipe(Layer.provide(DatabaseConfigLive)))
  )
);
