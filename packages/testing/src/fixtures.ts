import { Database } from "@avazal/db/client";
import { mailAccount, member, organization, user } from "@avazal/db/schema";
import type { OrganizationRole } from "@avazal/schema/access/org-permissions";
import {
  Member,
  MemberId,
  OrganizationId,
  UserId,
} from "@avazal/schema/principal";
import { Effect } from "effect";

const seeded = (
  organizationId: string,
  userId: string,
  memberId: string,
  role: OrganizationRole
) =>
  Member.make({
    userId: UserId.make(userId),
    organizationId: OrganizationId.make(organizationId),
    memberId: MemberId.make(memberId),
    role,
  });

export const seedOrganization = (slug: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const createdAt = new Date(0);
    const userId = `user_${slug}`;
    const organizationId = `org_${slug}`;
    const memberId = `member_${slug}`;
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
        id: memberId,
        organizationId,
        userId,
        role: "owner",
        createdAt,
      });
    });
    return seeded(organizationId, userId, memberId, "owner");
  });

export const seedMember = (organizationId: string, slug: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const createdAt = new Date(0);
    const userId = `user_${slug}`;
    const memberId = `member_${slug}`;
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
        id: memberId,
        organizationId,
        userId,
        role: "member",
        createdAt,
      });
    });
    return seeded(organizationId, userId, memberId, "member");
  });

export interface MailAccountSeed {
  readonly at?: Date;
  readonly email: string;
  readonly id: string;
  readonly organizationId: string;
  readonly userId: string;
}

export const seedMailAccount = ({
  at = new Date(0),
  email,
  id,
  organizationId,
  userId,
}: MailAccountSeed) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.insert(mailAccount).values({
        id,
        organizationId,
        userId,
        provider: "gmail",
        email,
        status: "Live",
        createdAt: at,
        updatedAt: at,
      })
    )
  );
