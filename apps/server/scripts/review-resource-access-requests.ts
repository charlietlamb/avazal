import { Database, DatabaseLive } from "@avazal/db/client";
import { accessRequest, resourceAccessRequest, user } from "@avazal/db/schema";
import { DatabaseConfigLive } from "@avazal/db-client/database-config";
import { BunRuntime } from "@effect/platform-bun";
import { eq, isNotNull, sql } from "drizzle-orm";
import { Config, Console, Effect, Layer } from "effect";

const review = Effect.gen(function* () {
  const db = yield* Database;
  const page = yield* Config.integer("RESOURCE_ACCESS_REVIEW_PAGE").pipe(
    Config.withDefault(1),
    Config.validate({
      message: "Expected a positive page number",
      validation: (value) => value > 0,
    })
  );
  const pageSize = 100;
  const rows = yield* Effect.promise(() =>
    db
      .select({
        userId: resourceAccessRequest.userId,
        email: user.email,
        sourceObjectId: resourceAccessRequest.sourceObjectId,
        createdAt: resourceAccessRequest.createdAt,
        legacy: sql<boolean>`false`.as("legacy"),
        rowId: sql<string>`''::text`.as("row_id"),
      })
      .from(resourceAccessRequest)
      .innerJoin(user, eq(user.id, resourceAccessRequest.userId))
      .unionAll(
        db
          .select({
            userId: accessRequest.userId,
            email: user.email,
            sourceObjectId: sql<string>`${accessRequest.sourceObjectId}`,
            createdAt: accessRequest.createdAt,
            legacy: sql<boolean>`true`,
            rowId: accessRequest.id,
          })
          .from(accessRequest)
          .innerJoin(user, eq(user.id, accessRequest.userId))
          .where(isNotNull(accessRequest.sourceObjectId))
      )
      .orderBy(sql`created_at, user_id, source_object_id, legacy, row_id`)
      .limit(pageSize)
      .offset((page - 1) * pageSize)
  );
  for (const { userId, email, sourceObjectId, createdAt, legacy } of rows) {
    yield* Console.log(
      JSON.stringify({ userId, email, sourceObjectId, createdAt, legacy })
    );
  }
});

BunRuntime.runMain(
  review.pipe(
    Effect.provide(DatabaseLive.pipe(Layer.provide(DatabaseConfigLive)))
  )
);
