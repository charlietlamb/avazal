import type { Database } from "@avazal/db/client";
import { member, user } from "@avazal/db/schema";
import { and, eq, inArray, isNull, lte, sql } from "drizzle-orm";
import { Effect, Runtime } from "effect";

export const DELETION_DELAY = 7 * 24 * 60 * 60 * 1000;

export const accountRepository = (db: typeof Database.Service) => ({
  find: (id: string) =>
    Effect.promise(
      async () => (await db.select().from(user).where(eq(user.id, id)))[0]
    ),
  due: (now: number) =>
    Effect.promise(() =>
      db
        .select({ id: user.id })
        .from(user)
        .where(lte(user.deletionRequestedAt, new Date(now - DELETION_DELAY)))
    ),
  schedule: (id: string, now: number) =>
    Effect.promise(() =>
      db
        .update(user)
        .set({ deletionRequestedAt: new Date(now) })
        .where(and(eq(user.id, id), isNull(user.deletionRequestedAt)))
    ),
  cancel: (id: string) =>
    Effect.promise(() =>
      db.update(user).set({ deletionRequestedAt: null }).where(eq(user.id, id))
    ),
  memberships: (id: string) =>
    Effect.promise(async () => {
      const mine = await db.select().from(member).where(eq(member.userId, id));
      if (mine.length === 0) {
        return [];
      }
      const all = await db
        .select()
        .from(member)
        .where(
          inArray(
            member.organizationId,
            mine.map((row) => row.organizationId)
          )
        );
      return mine.map((row) => {
        const peers = all.filter(
          (peer) => peer.organizationId === row.organizationId
        );
        return {
          ...row,
          onlyMember: peers.length === 1,
          blocked:
            row.role === "owner" &&
            peers.length > 1 &&
            !peers.some((peer) => peer.userId !== id && peer.role === "owner"),
        };
      });
    }),
  leave: (id: string) =>
    Effect.promise(() => db.delete(member).where(eq(member.id, id))),
  erase: (id: string) =>
    Effect.promise(() => db.delete(user).where(eq(user.id, id))),
});

export const withAccountLock = <A, E>(
  db: typeof Database.Service,
  id: string,
  effect: Effect.Effect<A, E>
) =>
  Effect.gen(function* () {
    const runtime = yield* Effect.runtime<never>();
    const result = yield* Effect.promise(() =>
      db.transaction(async (tx) => {
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtextextended(${`account-deletion:${id}`}, 0))`
        );
        return Runtime.runPromise(runtime)(Effect.either(effect));
      })
    );
    return yield* result;
  });
