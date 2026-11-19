import type { Database } from "@avazal/db/client";
import { githubDelivery } from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db/traced-query";
import { and, eq, isNull, lte, sql } from "drizzle-orm";

const query = tracedQuery("GithubInbox");
const LEASE_MS = 5 * 60_000;
const RECOVERY_BATCH = 30;
const pending = (now: Date) =>
  and(isNull(githubDelivery.reconciledAt), lte(githubDelivery.dueAt, now));

export const githubInbox = (db: typeof Database.Service) => ({
  due: (now: Date) =>
    query("due")(() =>
      db
        .select({ id: githubDelivery.id })
        .from(githubDelivery)
        .where(pending(now))
        .orderBy(githubDelivery.dueAt, githubDelivery.id)
        .limit(RECOVERY_BATCH)
    ),
  claim: (id: string, now: Date) =>
    query("claim")(async () => {
      const [delivery] = await db
        .update(githubDelivery)
        .set({
          dueAt: new Date(now.getTime() + LEASE_MS),
          fence: sql`${githubDelivery.fence} + 1`,
        })
        .where(and(eq(githubDelivery.id, id), pending(now)))
        .returning();
      return delivery;
    }),
  settle: (id: string, fence: number, now: Date) =>
    query("settle")(() =>
      db
        .update(githubDelivery)
        .set({ reconciledAt: now })
        .where(and(eq(githubDelivery.id, id), eq(githubDelivery.fence, fence)))
    ),
});
