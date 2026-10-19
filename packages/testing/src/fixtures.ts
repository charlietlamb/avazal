import { Database } from "@avazal/db/client";
import { member, organization, user } from "@avazal/db/schema";
import { Effect } from "effect";

export interface SeededOrganization {
  readonly organizationId: string;
  readonly userId: string;
}

export const seedOrganization = (slug: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const createdAt = new Date(0);
    const userId = `user_${slug}`;
    const organizationId = `org_${slug}`;
    yield* Effect.promise(async () => {
      await db.insert(user).values({
        id: userId,
        name: slug,
        email: `${slug}@example.com`,
        emailVerified: true,
        createdAt,
        updatedAt: createdAt,
      });
      await db
        .insert(organization)
        .values({ id: organizationId, name: slug, slug, createdAt });
      await db.insert(member).values({
        id: `member_${slug}`,
        organizationId,
        userId,
        role: "owner",
        createdAt,
      });
    });
    return { organizationId, userId } satisfies SeededOrganization;
  });

export const seedMember = (organizationId: string, slug: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const createdAt = new Date(0);
    const userId = `user_${slug}`;
    yield* Effect.promise(async () => {
      await db.insert(user).values({
        id: userId,
        name: slug,
        email: `${slug}@example.com`,
        emailVerified: true,
        createdAt,
        updatedAt: createdAt,
      });
      await db.insert(member).values({
        id: `member_${slug}`,
        organizationId,
        userId,
        role: "member",
        createdAt,
      });
    });
    return { organizationId, userId } satisfies SeededOrganization;
  });
