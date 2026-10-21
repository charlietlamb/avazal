import { contact, contactEmail } from "@avazal/db/schema";
import type { ContactId } from "@avazal/schema/contacts";
import { and, eq, inArray } from "drizzle-orm";
import type { ContactFacts } from "../domain/project-contact";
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

export const updateDerived = (
  db: Db,
  id: string,
  derived: DerivedContact,
  now: Date
) =>
  db
    .update(contact)
    .set({ ...derived, updatedAt: now })
    .where(eq(contact.id, id));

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
