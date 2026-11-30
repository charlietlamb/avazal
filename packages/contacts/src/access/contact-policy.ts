import { contact, member } from "@avazal/db/schema";
import type { Member, Session } from "@avazal/schema/principal";
import { and, eq, exists, type SQL, type SQLWrapper, sql } from "drizzle-orm";
import { type AnyPgColumn, alias, QueryBuilder } from "drizzle-orm/pg-core";

interface ContactColumns {
  readonly organizationId: AnyPgColumn;
  readonly userId: AnyPgColumn;
}

export const ownsContact = (
  owner: Session,
  row: ContactColumns = contact
): SQL | undefined =>
  and(
    eq(row.organizationId, owner.organizationId),
    eq(row.userId, owner.userId)
  );

const query = new QueryBuilder();
const policyContact = alias(contact, "policy_contact");
const policyOwner = alias(member, "policy_owner");

const ownerStillMember = exists(
  query
    .select({ one: sql`1` })
    .from(policyOwner)
    .where(
      and(
        eq(policyOwner.userId, policyContact.userId),
        eq(policyOwner.organizationId, policyContact.organizationId)
      )
    )
);

const liveContact = (id: SQLWrapper, ...conditions: (SQL | undefined)[]) =>
  exists(
    query
      .select({ one: sql`1` })
      .from(policyContact)
      .where(and(eq(policyContact.id, id), ownerStillMember, ...conditions))
  );

export const contactPolicy = {
  live: (id: SQLWrapper): SQL => liveContact(id),
  native: (viewer: Member, id: SQLWrapper) => ({
    manage: liveContact(id, ownsContact(viewer, policyContact)),
  }),
  organization: (id: SQLWrapper): SQL =>
    sql`(${query
      .select({ organizationId: policyContact.organizationId })
      .from(policyContact)
      .where(eq(policyContact.id, id))})`,
};
