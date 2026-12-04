import { and, asc, desc, eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { member } from "../tables/members";
import { session } from "../tables/sessions";

export type Reader = Pick<NodePgDatabase<Record<string, unknown>>, "select">;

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

const firstMember = async (
  db: Reader,
  userId: string
): Promise<MemberRow | undefined> => {
  const [row] = await db
    .select(memberColumns)
    .from(member)
    .where(eq(member.userId, userId))
    .orderBy(asc(member.createdAt))
    .limit(1);
  return row;
};

const lastActiveMember = async (
  db: Reader,
  userId: string
): Promise<MemberRow | undefined> => {
  const [row] = await db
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
    .limit(1);
  return row;
};

export const findMember = async (
  db: Reader,
  userId: string,
  organizationId: string
): Promise<MemberRow | undefined> => {
  const [row] = await db
    .select(memberColumns)
    .from(member)
    .where(
      and(eq(member.userId, userId), eq(member.organizationId, organizationId))
    )
    .limit(1);
  return row;
};

export const existingMember = async (db: Reader, userId: string) =>
  (await lastActiveMember(db, userId)) ?? (await firstMember(db, userId));
