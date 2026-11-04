import type { Database } from "@avazal/db/client";
import {
  member,
  memberDeparture,
  organization,
  session,
  user,
} from "@avazal/db/schema";
import { and, asc, desc, eq, isNull } from "drizzle-orm";

export type Db = typeof Database.Service;
export type Reader = Pick<Db, "select">;

export interface MemberRow {
  readonly id: string;
  readonly organizationId: string;
  readonly role: string;
}

const memberColumns = {
  id: member.id,
  organizationId: member.organizationId,
  role: member.role,
};

const firstMember = (db: Reader, userId: string) =>
  db
    .select(memberColumns)
    .from(member)
    .where(eq(member.userId, userId))
    .orderBy(asc(member.createdAt))
    .limit(1)
    .then(([row]): MemberRow | undefined => row);

const lastActiveMember = (db: Reader, userId: string) =>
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

export const autoJoinOrganizationId = (
  db: Reader,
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

export const findUser = (db: Reader, userId: string) =>
  db
    .select({
      email: user.email,
      emailVerified: user.emailVerified,
      name: user.name,
    })
    .from(user)
    .where(eq(user.id, userId))
    .then(([row]) => row);

export const findMember = (
  db: Reader,
  userId: string,
  organizationId: string
) =>
  db
    .select(memberColumns)
    .from(member)
    .where(
      and(eq(member.userId, userId), eq(member.organizationId, organizationId))
    )
    .limit(1)
    .then(([row]): MemberRow | undefined => row);

export const existingMember = async (db: Reader, userId: string) =>
  (await lastActiveMember(db, userId)) ?? (await firstMember(db, userId));

export const sessionOrganizationId = (
  db: Reader,
  token: string,
  userId: string
) =>
  db
    .select({ organizationId: session.activeOrganizationId })
    .from(session)
    .where(and(eq(session.token, token), eq(session.userId, userId)))
    .then(([row]) => row?.organizationId);
