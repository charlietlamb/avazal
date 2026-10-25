import { contact, contactEmail } from "@avazal/db/schema";
import type { ContactId } from "@avazal/schema/contacts";
import { Strength } from "@avazal/schema/contacts";
import { and, eq, inArray, isNull, lte, type SQL, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { Schema } from "effect";
import type { EnrichedFields } from "../domain/people-merge";
import type { ContactFacts } from "../domain/project-contact";
import { byAddressChunks, emailIsOneOf } from "./addresses";
import type { Db, Owner, Sealed } from "./interactions";
import { ContactEmails, Contacts } from "./sealed-tables";

export interface DerivedContact extends ContactFacts {
  readonly company: string | null;
  readonly internal: boolean;
  readonly name: string | null;
}

type ContactOwner = Pick<Owner, "organizationId" | "userId">;

export const emailColumns = {
  organizationId: contactEmail.organizationId,
  userId: contactEmail.userId,
  address: contactEmail.address,
  addressLookup: contactEmail.addressLookup,
  contactId: contactEmail.contactId,
};

export const contactsByAddress = async (
  db: Db,
  sealed: Sealed,
  owner: ContactOwner,
  addresses: readonly string[]
) => {
  const rows = await byAddressChunks(addresses, async (chunk) =>
    sealed.open(
      ContactEmails,
      await db
        .select(emailColumns)
        .from(contactEmail)
        .where(
          and(
            eq(contactEmail.organizationId, owner.organizationId),
            eq(contactEmail.userId, owner.userId),
            await emailIsOneOf(sealed, owner.organizationId, chunk)
          )
        )
    )
  );
  return new Map(rows.map((row) => [row.address, row.contactId]));
};

export const insertContactEmails = async (
  db: Db,
  sealed: Sealed,
  owner: ContactOwner,
  rows: readonly { readonly address: string; readonly contactId: string }[]
) => {
  if (rows.length === 0) {
    return;
  }
  const values = await sealed.seal(
    ContactEmails,
    rows.map((row) => ({
      ...row,
      organizationId: owner.organizationId,
      userId: owner.userId,
    }))
  );
  await db.insert(contactEmail).values(values).onConflictDoNothing();
};

export const insertContacts = async (
  db: Db,
  sealed: Sealed,
  owner: ContactOwner,
  created: readonly { readonly id: ContactId; readonly address: string }[],
  now: Date
) => {
  if (created.length === 0) {
    return;
  }
  const scope = { organizationId: owner.organizationId, userId: owner.userId };
  const emails = await sealed.seal(
    ContactEmails,
    created.map(({ id, address }) => ({ ...scope, address, contactId: id }))
  );
  await db.transaction(async (tx) => {
    await tx.insert(contact).values(
      created.map(({ id }) => ({
        id,
        ...scope,
        createdAt: now,
        updatedAt: now,
      }))
    );
    await tx.insert(contactEmail).values(emails);
  });
};

export const contactAddresses = async (
  db: Db,
  sealed: Sealed,
  contactIds: readonly string[]
) =>
  sealed.open(
    ContactEmails,
    await db
      .select(emailColumns)
      .from(contactEmail)
      .where(inArray(contactEmail.contactId, [...contactIds]))
  );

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

export const updateDerived = async (
  db: Db,
  sealed: Sealed,
  stored: { readonly id: string; readonly organizationId: string },
  derived: DerivedContact & EnrichedFields,
  now: Date
) => {
  const [values] = await sealed.seal(Contacts, [{ ...stored, ...derived }]);
  if (values === undefined) {
    return;
  }
  await db
    .update(contact)
    .set({ ...values, updatedAt: now })
    .where(eq(contact.id, stored.id));
};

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

const isStrength = Schema.is(Strength);

export const asStrength = (value: string): Strength =>
  isStrength(value) ? value : "none";

export const strengthRank = (column: AnyPgColumn) =>
  sql<number>`case ${column} when 'strong' then 0 when 'good' then 1 when 'weak' then 2 else 3 end`;

export const lastInteractionAt = () =>
  sql`greatest(${contact.lastEmailedAt}, ${contact.lastMetAt})`.mapWith(
    contact.lastEmailedAt
  ) as SQL<Date | null>;

export const displayName = (row: {
  readonly name: string | null;
  readonly nameOverride: string | null;
}) => row.nameOverride ?? row.name;
