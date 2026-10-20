import type { Database } from "@avazal/db/client";
import { member, organization, session, user } from "@avazal/db/schema";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import {
  autoJoinLookupDomain,
  type MembershipPlan,
  planMembership,
  workspaceName,
  workspaceSlug,
} from "./membership-plan";

type Db = typeof Database.Service;

export interface MembershipApi {
  readonly addMember: (input: {
    readonly body: {
      readonly organizationId: string;
      readonly role: "member";
      readonly userId: string;
    };
  }) => Promise<unknown>;
  readonly createOrganization: (input: {
    readonly body: {
      readonly name: string;
      readonly slug: string;
      readonly userId: string;
    };
  }) => Promise<{ readonly id: string } | null>;
}

const SLUG_SUFFIX_LENGTH = 6;

const firstOrganizationId = (db: Db, userId: string) =>
  db
    .select({ organizationId: member.organizationId })
    .from(member)
    .where(eq(member.userId, userId))
    .orderBy(asc(member.createdAt))
    .limit(1)
    .then(([row]) => row?.organizationId);

const lastActiveOrganizationId = (db: Db, userId: string) =>
  db
    .select({ organizationId: member.organizationId })
    .from(session)
    .innerJoin(
      member,
      and(
        eq(member.organizationId, session.activeOrganizationId),
        eq(member.userId, userId)
      )
    )
    .where(eq(session.userId, userId))
    .orderBy(desc(session.updatedAt))
    .limit(1)
    .then(([row]) => row?.organizationId);

const autoJoinOrganizationId = (db: Db, domain: string | null) =>
  domain
    ? db
        .select({ id: organization.id })
        .from(organization)
        .where(eq(organization.autoJoinDomain, domain))
        .then(([row]) => row?.id)
    : Promise.resolve(undefined);

const findUser = (db: Db, userId: string) =>
  db
    .select({
      email: user.email,
      emailVerified: user.emailVerified,
      name: user.name,
    })
    .from(user)
    .where(eq(user.id, userId))
    .then(([row]) => row);

const isMember = (db: Db, userId: string, organizationId: string) =>
  db
    .select({ id: member.id })
    .from(member)
    .where(
      and(eq(member.userId, userId), eq(member.organizationId, organizationId))
    )
    .limit(1)
    .then(([row]) => row !== undefined);

export const makeResolveOrganization =
  (db: Db, ensure: (userId: string) => Promise<string | undefined>) =>
  async (
    userId: string,
    activeOrganizationId: string | null | undefined
  ): Promise<string | undefined> =>
    activeOrganizationId && (await isMember(db, userId, activeOrganizationId))
      ? activeOrganizationId
      : ensure(userId);

const existingOrganizationId = async (db: Db, userId: string) =>
  (await lastActiveOrganizationId(db, userId)) ??
  (await firstOrganizationId(db, userId));

const settleMembership = async (
  db: Db,
  api: () => MembershipApi,
  userId: string
): Promise<string | undefined> => {
  const existing = await existingOrganizationId(db, userId);
  if (existing) {
    return existing;
  }
  const found = await findUser(db, userId);
  if (!found) {
    return;
  }
  const plan: MembershipPlan = planMembership({
    existingOrganizationId: existing,
    domainOrganizationId: await autoJoinOrganizationId(
      db,
      autoJoinLookupDomain(found)
    ),
  });
  switch (plan._tag) {
    case "Keep":
      return plan.organizationId;
    case "Join":
      await api().addMember({
        body: { userId, organizationId: plan.organizationId, role: "member" },
      });
      return plan.organizationId;
    case "Create": {
      const name = workspaceName(found);
      const created = await api().createOrganization({
        body: {
          name,
          slug: workspaceSlug(
            name,
            crypto.randomUUID().slice(0, SLUG_SUFFIX_LENGTH)
          ),
          userId,
        },
      });
      return created?.id;
    }
    default:
      return plan satisfies never;
  }
};

export const makeEnsureMembership =
  (db: Db, api: () => MembershipApi) =>
  async (userId: string): Promise<string | undefined> =>
    (await existingOrganizationId(db, userId)) ??
    db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtext(${`membership:${userId}`}))`
      );
      return settleMembership(db, api, userId);
    });
