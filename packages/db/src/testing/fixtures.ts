import type { OrganizationRole } from "@avazal/schema/access/org-permissions";
import {
  Member,
  MemberId,
  OrganizationId,
  UserId,
} from "@avazal/schema/principal";
import { Effect } from "effect";
import { Database } from "../client";
import { mailAccount, member, organization, user } from "../schema";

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

const EPOCH = new Date(0);

const insertMembership = (
  organizationId: string,
  slug: string,
  role: OrganizationRole
) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const userId = `user_${slug}`;
    const memberId = `member_${slug}`;
    yield* Effect.promise(async () => {
      await db.insert(user).values({
        id: userId,
        name: slug,
        email: `${slug}@example.com`,
        emailVerified: true,
        createdAt: EPOCH,
        updatedAt: EPOCH,
      });
      await db.insert(member).values({
        id: memberId,
        organizationId,
        userId,
        role,
        createdAt: EPOCH,
      });
    });
    return seeded(organizationId, userId, memberId, role);
  });

export const seedOrganization = (slug: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const organizationId = `org_${slug}`;
    yield* Effect.promise(() =>
      db
        .insert(organization)
        .values({ id: organizationId, name: slug, slug, createdAt: EPOCH })
    );
    return yield* insertMembership(organizationId, slug, "owner");
  });

export const seedMember = (
  organizationId: string,
  slug: string,
  role: OrganizationRole = "member"
) => insertMembership(organizationId, slug, role);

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
