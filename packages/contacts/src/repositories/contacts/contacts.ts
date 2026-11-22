import { contact, contactEmail } from "@avazal/db/schema";
import type { ContactId, Strength } from "@avazal/schema/contacts/contacts";
import { and, eq, inArray, isNull, lte, type SQL, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { Effect } from "effect";
import type { ContactFacts } from "../../domain/project-contact";
import { byAddressChunks, emailIsOneOf } from "../addresses";
import { ContactEmails, Contacts } from "../sealing/sealed-tables";
import type { Db, Owner, Sealed } from "../types";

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

export const contactsByAddress = (
  db: Db,
  sealed: Sealed,
  owner: ContactOwner,
  addresses: readonly string[]
) =>
  Effect.gen(function* () {
    const rows = yield* byAddressChunks(addresses, (chunk) =>
      Effect.gen(function* () {
        const isOneOf = yield* emailIsOneOf(
          sealed,
          owner.organizationId,
          chunk
        );
        const stored = yield* Effect.promise(() =>
          db
            .select(emailColumns)
            .from(contactEmail)
            .where(
              and(
                eq(contactEmail.organizationId, owner.organizationId),
                eq(contactEmail.userId, owner.userId),
                isOneOf
              )
            )
        );
        return yield* sealed.open(ContactEmails, stored);
      })
    );
    return new Map(rows.map((row) => [row.address, row.contactId]));
  });

export const insertContacts = (
  db: Db,
  sealed: Sealed,
  owner: ContactOwner,
  created: readonly { readonly id: ContactId; readonly address: string }[],
  now: Date
) =>
  Effect.gen(function* () {
    if (created.length === 0) {
      return;
    }
    const scope = {
      organizationId: owner.organizationId,
      userId: owner.userId,
    };
    const emails = yield* sealed.seal(
      ContactEmails,
      created.map(({ id, address }) => ({ ...scope, address, contactId: id }))
    );
    yield* Effect.promise(() =>
      db.transaction(async (tx) => {
        await tx.insert(contact).values(
          created.map(({ id }) => ({
            id,
            ...scope,
            createdAt: now,
            updatedAt: now,
          }))
        );
        await tx.insert(contactEmail).values(emails);
      })
    );
  });

export const removeContactEmails = (
  db: Db,
  sealed: Sealed,
  owner: ContactOwner,
  addresses: readonly string[]
) =>
  byAddressChunks(addresses, (chunk) =>
    Effect.gen(function* () {
      const isOneOf = yield* emailIsOneOf(sealed, owner.organizationId, chunk);
      yield* Effect.promise(() =>
        db
          .delete(contactEmail)
          .where(
            and(
              eq(contactEmail.organizationId, owner.organizationId),
              eq(contactEmail.userId, owner.userId),
              isOneOf
            )
          )
      );
      return [];
    })
  );

export const contactAddresses = (
  db: Db,
  sealed: Sealed,
  contactIds: readonly string[]
) =>
  Effect.flatMap(
    Effect.promise(() =>
      db
        .select(emailColumns)
        .from(contactEmail)
        .where(inArray(contactEmail.contactId, [...contactIds]))
    ),
    (rows) => sealed.open(ContactEmails, rows)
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

export const updateDerived = (
  db: Db,
  sealed: Sealed,
  stored: { readonly id: string; readonly organizationId: string },
  derived: DerivedContact,
  now: Date
) =>
  Effect.gen(function* () {
    const [values] = yield* sealed.seal(Contacts, [{ ...stored, ...derived }]);
    if (values === undefined) {
      return;
    }
    const { company, ...facts } = values;
    yield* Effect.promise(() =>
      db.transaction(async (tx) => {
        await tx
          .update(contact)
          .set({ ...facts, updatedAt: now })
          .where(eq(contact.id, stored.id));
        await tx
          .update(contact)
          .set({ company })
          .where(and(eq(contact.id, stored.id), isNull(contact.company)));
      })
    );
  });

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

export const STRENGTH_ORDER: Readonly<Record<Strength, number>> = {
  strong: 0,
  good: 1,
  weak: 2,
  none: 3,
};

const UNRANKED = 3;

export const strengthRank = (column: AnyPgColumn) =>
  sql<number>`case ${column} ${sql.join(
    Object.entries(STRENGTH_ORDER).map(([strength, rank]) =>
      sql.raw(`when '${strength}' then ${rank}`)
    ),
    sql` `
  )} else ${sql.raw(String(UNRANKED))} end`;

export const lastInteractionAt = () =>
  sql`greatest(${contact.lastEmailedAt}, ${contact.lastMetAt})`.mapWith(
    contact.lastEmailedAt
  ) as SQL<Date | null>;

export const displayName = (row: {
  readonly name: string | null;
  readonly nameOverride: string | null;
}) => row.nameOverride ?? row.name;
