import type { Database } from "@avazal/db/client";
import {
  member,
  memberDeparture,
  organization,
  session,
  user,
} from "@avazal/db/schema";
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import {
  autoJoinLookupDomain,
  type MembershipPlan,
  planMembership,
  workspaceName,
  workspaceSlug,
} from "./membership-plan";

type Db = typeof Database.Service;

export interface MemberRow {
  readonly id: string;
  readonly organizationId: string;
  readonly role: string;
}

export interface MembershipApi {
  readonly addMember: (input: {
    readonly body: {
      readonly organizationId: string;
      readonly role: "member";
      readonly userId: string;
    };
  }) => Promise<MemberRow | null>;
  readonly createOrganization: (input: {
    readonly body: {
      readonly name: string;
      readonly slug: string;
      readonly userId: string;
    };
  }) => Promise<{
    readonly members: readonly (MemberRow | undefined)[];
  } | null>;
}

const SLUG_SUFFIX_LENGTH = 6;

const memberColumns = {
  id: member.id,
  organizationId: member.organizationId,
  role: member.role,
};

const firstMember = (db: Db, userId: string) =>
  db
    .select(memberColumns)
    .from(member)
    .where(eq(member.userId, userId))
    .orderBy(asc(member.createdAt))
    .limit(1)
    .then(([row]): MemberRow | undefined => row);

const lastActiveMember = (db: Db, userId: string) =>
  db
    .select(memberColumns)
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
    .then(([row]): MemberRow | undefined => row);

const autoJoinOrganizationId = (
  db: Db,
  userId: string,
  domain: string | null
) =>
  domain
    ? db
        .select({ id: organization.id })
        .from(organization)
        .leftJoin(
          memberDeparture,
          and(
            eq(memberDeparture.organizationId, organization.id),
            eq(memberDeparture.userId, userId)
          )
        )
        .where(
          and(
            eq(organization.autoJoinDomain, domain),
            isNull(memberDeparture.userId)
          )
        )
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

export const findMember = (db: Db, userId: string, organizationId: string) =>
  db
    .select(memberColumns)
    .from(member)
    .where(
      and(eq(member.userId, userId), eq(member.organizationId, organizationId))
    )
    .limit(1)
    .then(([row]): MemberRow | undefined => row);

export const makeResolveMember =
  (db: Db, ensure: (userId: string) => Promise<MemberRow | undefined>) =>
  async (
    userId: string,
    activeOrganizationId: string | null | undefined
  ): Promise<MemberRow | undefined> =>
    (activeOrganizationId
      ? await findMember(db, userId, activeOrganizationId)
      : undefined) ?? ensure(userId);

export const existingMember = async (db: Db, userId: string) =>
  (await lastActiveMember(db, userId)) ?? (await firstMember(db, userId));

const settleMembership = async (
  db: Db,
  api: () => MembershipApi,
  userId: string
): Promise<MemberRow | undefined> => {
  const existing = await existingMember(db, userId);
  if (existing) {
    return existing;
  }
  const found = await findUser(db, userId);
  if (!found) {
    return;
  }
  const plan: MembershipPlan = planMembership({
    existingOrganizationId: undefined,
    domainOrganizationId: await autoJoinOrganizationId(
      db,
      userId,
      autoJoinLookupDomain(found)
    ),
  });
  switch (plan._tag) {
    case "Keep":
      return findMember(db, userId, plan.organizationId);
    case "Join":
      return (
        (await api().addMember({
          body: { userId, organizationId: plan.organizationId, role: "member" },
        })) ?? undefined
      );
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
      return created?.members[0];
    }
    default:
      return plan satisfies never;
  }
};

export const makeEnsureMembership =
  (db: Db, api: () => MembershipApi) =>
  async (userId: string): Promise<MemberRow | undefined> =>
    (await existingMember(db, userId)) ??
    db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtext(${`membership:${userId}`}))`
      );
      return settleMembership(db, api, userId);
    });
