import { contact, contactDisplayName, contactEmail } from "@avazal/db/schema";
import type { ContactId } from "@avazal/schema/contacts";
import { Strength } from "@avazal/schema/contacts";
import type { Session } from "@avazal/schema/mail";
import {
  and,
  eq,
  ilike,
  inArray,
  isNull,
  like,
  lte,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { Schema } from "effect";
import type { EnrichedFields } from "../domain/people-merge";
import type { ContactFacts } from "../domain/project-contact";
import { SEARCH_LIMIT, type SearchCandidate } from "../domain/search-rank";
import type { Db, Owner } from "./interactions";

export interface DerivedContact extends ContactFacts {
  readonly company: string | null;
  readonly internal: boolean;
  readonly name: string | null;
}

export const contactsByAddress = async (
  db: Db,
  owner: Owner,
  addresses: readonly string[]
) => {
  const rows = await db
    .select({
      address: contactEmail.address,
      contactId: contactEmail.contactId,
    })
    .from(contactEmail)
    .where(
      and(
        eq(contactEmail.organizationId, owner.organizationId),
        eq(contactEmail.userId, owner.userId),
        inArray(contactEmail.address, [...addresses])
      )
    );
  return new Map(rows.map((row) => [row.address, row.contactId]));
};

export const insertContacts = async (
  db: Db,
  owner: Owner,
  created: readonly { readonly id: ContactId; readonly address: string }[],
  now: Date
) => {
  if (created.length === 0) {
    return;
  }
  const scope = { organizationId: owner.organizationId, userId: owner.userId };
  await db.transaction(async (tx) => {
    await tx.insert(contact).values(
      created.map(({ id }) => ({
        id,
        ...scope,
        createdAt: now,
        updatedAt: now,
      }))
    );
    await tx
      .insert(contactEmail)
      .values(
        created.map(({ id, address }) => ({ ...scope, address, contactId: id }))
      );
  });
};

export const contactAddresses = async (db: Db, contactIds: readonly string[]) =>
  db
    .select({
      contactId: contactEmail.contactId,
      address: contactEmail.address,
      organizationId: contactEmail.organizationId,
      userId: contactEmail.userId,
    })
    .from(contactEmail)
    .where(inArray(contactEmail.contactId, [...contactIds]));

export const pastNextMeetings = async (db: Db, owner: Owner, now: Date) => {
  const rows = await db
    .select({ id: contact.id })
    .from(contact)
    .where(
      and(
        eq(contact.organizationId, owner.organizationId),
        eq(contact.userId, owner.userId),
        lte(contact.nextMeetingAt, now)
      )
    );
  return rows.map((row) => row.id);
};

export const updateDerived = (
  db: Db,
  id: string,
  derived: DerivedContact & EnrichedFields,
  now: Date
) =>
  db
    .update(contact)
    .set({ ...derived, updatedAt: now })
    .where(eq(contact.id, id));

/* Keeps contacts the user pinned, hid or renamed. */
export const deleteContactsWithoutEvidence = async (
  db: Db,
  contactIds: readonly string[]
) => {
  if (contactIds.length === 0) {
    return;
  }
  await db
    .delete(contact)
    .where(
      and(
        inArray(contact.id, [...contactIds]),
        eq(contact.pinned, false),
        eq(contact.hidden, false),
        isNull(contact.nameOverride)
      )
    );
};

export const mergeContacts = (db: Db, intoId: string, fromId: string) =>
  db.transaction(async (tx) => {
    const [into] = await tx
      .select({
        organizationId: contact.organizationId,
        userId: contact.userId,
      })
      .from(contact)
      .where(eq(contact.id, intoId));
    if (!into || intoId === fromId) {
      return false;
    }
    const owned = and(
      eq(contact.id, fromId),
      eq(contact.organizationId, into.organizationId),
      eq(contact.userId, into.userId)
    );
    const [from] = await tx
      .select({ id: contact.id })
      .from(contact)
      .where(owned);
    if (!from) {
      return false;
    }
    await tx
      .update(contactEmail)
      .set({ contactId: intoId })
      .where(eq(contactEmail.contactId, fromId));
    await tx.delete(contact).where(owned);
    return true;
  });

const LIKE_SPECIAL = /[\\%_]/g;
const isStrength = Schema.is(Strength);

export const asStrength = (value: string): Strength =>
  isStrength(value) ? value : "none";

export const strengthRank = (column: AnyPgColumn) =>
  sql<number>`case ${column} when 'strong' then 0 when 'good' then 1 when 'weak' then 2 else 3 end`;

export const lastInteractionAt = () =>
  sql`greatest(${contact.lastEmailedAt}, ${contact.lastMetAt})`.mapWith(
    contact.lastEmailedAt
  ) as SQL<Date | null>;

const escapeLike = (text: string) => text.replace(LIKE_SPECIAL, "\\$&");

export const searchCandidates = async (
  db: Db,
  owner: Session,
  query: string
): Promise<readonly SearchCandidate[]> => {
  const prefix = `${escapeLike(query)}%`;
  const display = contactDisplayName(contact);
  const best = db
    .selectDistinctOn([contact.id], {
      id: contact.id,
      name: sql<string | null>`${display}`.as("display_name"),
      address: contactEmail.address,
      strength: contact.strength,
      hidden: contact.hidden,
      tier: sql<number>`case when ${contactEmail.address} = ${query} then 0 when ${contactEmail.address} like ${prefix} then 1 when ${display} ilike ${prefix} then 2 else 3 end`.as(
        "tier"
      ),
      strengthOrder: strengthRank(contact.strength).as("strength_order"),
      lastInteractionAt: lastInteractionAt().as("last_interaction_at"),
    })
    .from(contactEmail)
    .innerJoin(contact, eq(contact.id, contactEmail.contactId))
    .where(
      and(
        eq(contactEmail.organizationId, owner.organizationId),
        eq(contactEmail.userId, owner.userId),
        eq(contact.hidden, false),
        or(
          like(contactEmail.address, prefix),
          ilike(display, prefix),
          ilike(display, `% ${prefix}`)
        )
      )
    )
    .orderBy(contact.id, sql`tier`, contactEmail.address)
    .as("best");
  const rows = await db
    .select({
      id: best.id,
      name: best.name,
      address: best.address,
      strength: best.strength,
      lastInteractionAt: best.lastInteractionAt,
      hidden: best.hidden,
    })
    .from(best)
    .orderBy(
      best.tier,
      best.strengthOrder,
      sql`${best.lastInteractionAt} desc nulls last`
    )
    .limit(SEARCH_LIMIT);
  return rows.map((row) => ({ ...row, strength: asStrength(row.strength) }));
};
