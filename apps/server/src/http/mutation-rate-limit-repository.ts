import type { Database } from "@avazal/db/client";
import { requestRateLimit } from "@avazal/db/schema";
import type { UserId } from "@avazal/schema/principal";
import { sql } from "drizzle-orm";
import { Effect } from "effect";

export const hitMutationWindow = (
  db: Database["Type"],
  userId: UserId,
  now: number,
  windowMs: number
) =>
  Effect.promise(() => {
    const expired = sql`${requestRateLimit.windowStartedAt} <= ${new Date(now - windowMs)}::timestamptz`;
    return db
      .insert(requestRateLimit)
      .values({ userId, windowStartedAt: new Date(now), count: 1 })
      .onConflictDoUpdate({
        target: requestRateLimit.userId,
        set: {
          windowStartedAt: sql`case when ${expired} then ${new Date(now)}::timestamptz else ${requestRateLimit.windowStartedAt} end`,
          count: sql`case when ${expired} then 1 else ${requestRateLimit.count} + 1 end`,
        },
      })
      .returning({
        count: requestRateLimit.count,
        windowStartedAt: requestRateLimit.windowStartedAt,
      })
      .then(([row]) => row);
  });
