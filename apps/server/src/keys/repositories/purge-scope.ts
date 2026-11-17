import type { KeyScope } from "@avazal/crypto/scopes/scope";
import { advisoryXactLock } from "@avazal/db/advisory-lock";
import { Database } from "@avazal/db/client";
import { dataKey } from "@avazal/db/schema";
import { eq } from "drizzle-orm";
import { Effect, Runtime } from "effect";
import { scopeIsPurgeable } from "./purge-candidates";
import { deleteScopeOwner, ownerIsDisconnected } from "./purge-owner";
import { purgeRows } from "./purge-rows";

export const purgeScope = (
  scope: KeyScope,
  before: Date,
  now: Date,
  blobs: Effect.Effect<{ count: number; remaining: boolean }>
) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const run = Runtime.runPromise(yield* Effect.runtime<never>());
    const result = yield* Effect.promise(() =>
      db.transaction(async (tx) => {
        await advisoryXactLock(tx, `scope:${scope}`, "hashtextextended");
        if (
          !(
            (await scopeIsPurgeable(tx, scope, before)) &&
            (await ownerIsDisconnected(tx, scope))
          )
        ) {
          return {
            remaining: false,
            counts: {},
            blobs: 0,
            owners: 0,
            skipped: true,
          };
        }
        const rows = await purgeRows(tx, scope);
        const objects = await run(blobs);
        const remaining = rows.remaining || objects.remaining;
        if (remaining) {
          return {
            ...rows,
            remaining,
            blobs: objects.count,
            owners: 0,
            skipped: false,
          };
        }
        const owners = await deleteScopeOwner(tx, scope);
        await tx
          .update(dataKey)
          .set({ purgedAt: now })
          .where(eq(dataKey.scope, scope));
        return { ...rows, blobs: objects.count, owners, skipped: false };
      })
    );
    yield* Effect.logInfo("destroyed scope purge").pipe(
      Effect.annotateLogs({ scope, ...result })
    );
    return result.remaining;
  }).pipe(Effect.withSpan("ScopePurge.run"));
