import { Database } from "@avazal/db/client";
import { member, organization, user } from "@avazal/db/schema";
import { Clock, Effect } from "effect";

export const seedAuditWorkspace = (id: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const now = new Date(yield* Clock.currentTimeMillis);
    const userId = `user_${id}`;
    yield* Effect.promise(async () => {
      await db
        .insert(organization)
        .values({ id, name: id, slug: id, createdAt: now });
      await db.insert(user).values({
        id: userId,
        name: "content-canary-name",
        email: `${id}@content-canary.test`,
        emailVerified: true,
        createdAt: now,
        updatedAt: now,
      });
      await db.insert(member).values({
        id: `member_${id}`,
        organizationId: id,
        userId,
        role: "owner",
        createdAt: now,
      });
    });
    return { db, now, organizationId: id, userId, memberId: `member_${id}` };
  });
