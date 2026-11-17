import { deleteSessionKeys } from "@avazal/auth/agents/agent-key-rows";
import type { Database } from "@avazal/db/client";
import { dataKey, session, verification } from "@avazal/db/schema";
import { eq, lt, sql } from "drizzle-orm";

type Db = Database["Type"];
export type PurgeTransaction = Parameters<Parameters<Db["transaction"]>[0]>[0];

export const purgeableScopes = (db: Pick<Db, "select">, before: Date) =>
  db
    .select({ scope: dataKey.scope })
    .from(dataKey)
    .groupBy(dataKey.scope)
    .having(sql`
    count(*) filter (where ${dataKey.destroyedAt} is null) = 0
    and max(${dataKey.destroyedAt}) < ${before}
    and count(*) filter (where ${dataKey.purgedAt} is null) > 0
  `);

export const scopeIsPurgeable = async (
  tx: PurgeTransaction,
  scope: string,
  before: Date
) => {
  const candidates = purgeableScopes(tx, before).as("candidates");
  const rows = await tx
    .select()
    .from(candidates)
    .where(eq(candidates.scope, scope));
  return rows.length > 0;
};

export const deleteExpiredAuth = async (db: Db, now: Date) => {
  const sessions = await db.transaction(async (tx) => {
    const expired = await tx
      .delete(session)
      .where(lt(session.expiresAt, now))
      .returning({ id: session.id, userId: session.userId });
    for (const ended of expired) {
      await deleteSessionKeys(tx, ended.userId, ended.id);
    }
    return expired;
  });
  const verifications = await db
    .delete(verification)
    .where(lt(verification.expiresAt, now))
    .returning({ id: verification.id });
  return { sessions: sessions.length, verifications: verifications.length };
};
