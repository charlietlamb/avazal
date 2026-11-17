import { advisoryXactLock } from "@avazal/db/advisory-lock";
import { Database } from "@avazal/db/client";
import { dataKey } from "@avazal/db/schema";
import { isUniqueViolation } from "@avazal/db/unique-violation";
import { and, asc, eq, isNotNull, isNull, lte, max, sql } from "drizzle-orm";
import { Effect, Layer, Option } from "effect";
import { DataKeyId } from "./data-key-id";
import { DataKeyStore, type NewDataKey } from "./data-key-store";

const conflictAsFalse = (run: () => Promise<unknown>) =>
  Effect.tryPromise({ try: run, catch: (cause) => cause }).pipe(
    Effect.as(true),
    Effect.catchIf(isUniqueViolation, () => Effect.succeed(false)),
    Effect.orDie
  );

export const DataKeyStoreLive = Layer.effect(
  DataKeyStore,
  Effect.gen(function* () {
    const db = yield* Database;

    const insertRow = async (
      tx: Pick<typeof db, "select" | "insert">,
      key: NewDataKey
    ) => {
      const [row] = await tx
        .select({ version: max(dataKey.version) })
        .from(dataKey)
        .where(eq(dataKey.scope, key.scope));
      await tx
        .insert(dataKey)
        .values({ ...key, version: (row?.version ?? 0) + 1 });
    };

    return DataKeyStore.of({
      scopeKeys: (scope) =>
        Effect.promise(() =>
          db
            .select()
            .from(dataKey)
            .where(eq(dataKey.scope, scope))
            .orderBy(asc(dataKey.version))
        ),
      byId: (id) =>
        Effect.promise(() =>
          db.select().from(dataKey).where(eq(dataKey.id, id)).limit(1)
        ).pipe(Effect.map((rows) => Option.fromNullable(rows[0]))),
      insertCurrent: (key) =>
        conflictAsFalse(() =>
          db.transaction(async (tx) => {
            await advisoryXactLock(
              tx,
              `scope:${key.scope}`,
              "hashtextextended"
            );
            await insertRow(tx, key);
          })
        ),
      rotate: (scope, retiredAt, next) =>
        conflictAsFalse(() =>
          db.transaction(async (tx) => {
            await advisoryXactLock(tx, `scope:${scope}`, "hashtextextended");
            await tx
              .update(dataKey)
              .set({ retiredAt })
              .where(
                and(
                  eq(dataKey.scope, scope),
                  isNull(dataKey.retiredAt),
                  isNull(dataKey.destroyedAt)
                )
              );
            await insertRow(tx, next);
          })
        ),
      reserveSeals: (id, count) =>
        Effect.promise(() =>
          db
            .update(dataKey)
            .set({ sealsReserved: sql`${dataKey.sealsReserved} + ${count}` })
            .where(eq(dataKey.id, id))
            .returning({ total: dataKey.sealsReserved })
        ).pipe(
          Effect.map((rows) => rows[0]?.total ?? Number.POSITIVE_INFINITY)
        ),
      /* Destroying skips retirement on purpose so a tenant can be crypto-shredded at once. */
      destroyScope: (scope, at) =>
        Effect.promise(() =>
          db
            .update(dataKey)
            .set({ wrappedKey: null, destroyedAt: at })
            .where(and(eq(dataKey.scope, scope), isNull(dataKey.destroyedAt)))
            .returning({ id: dataKey.id })
        ).pipe(Effect.map((rows) => rows.map((row) => DataKeyId.make(row.id)))),
      destroyKey: (id, at) =>
        Effect.promise(() =>
          db
            .update(dataKey)
            .set({ wrappedKey: null, destroyedAt: at })
            .where(and(eq(dataKey.id, id), isNull(dataKey.destroyedAt)))
        ).pipe(Effect.asVoid),
      retiredBy: (at) =>
        Effect.promise(() =>
          db
            .select()
            .from(dataKey)
            .where(
              and(
                isNotNull(dataKey.retiredAt),
                lte(dataKey.retiredAt, at),
                isNull(dataKey.destroyedAt)
              )
            )
        ),
    });
  })
);
