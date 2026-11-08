import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { contact } from "@avazal/db/schema";
import {
  ContactId,
  type ContactSummary,
} from "@avazal/schema/contacts/contacts";
import type { Session } from "@avazal/schema/principal";
import { and, desc, eq, sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { Contacts } from "../sealing/sealed-tables";
import type { Db, Sealed } from "../types";
import {
  contactAddresses,
  displayName,
  lastInteractionAt,
  strengthRank,
} from "./contacts";

const toContactId = Schema.decodeUnknownSync(ContactId);

export const ownedBy = (owner: Session) =>
  and(
    eq(contact.organizationId, owner.organizationId),
    eq(contact.userId, owner.userId)
  );

export const summaryColumns = {
  id: contact.id,
  organizationId: contact.organizationId,
  name: contact.name,
  nameOverride: contact.nameOverride,
  photoUrl: contact.photoUrl,
  company: contact.company,
  title: contact.title,
  strength: contact.strength,
  pinned: contact.pinned,
  lastInteractionAt: lastInteractionAt(),
};

const addressesOf = (db: Db, sealed: Sealed, contactIds: readonly string[]) =>
  Effect.gen(function* () {
    const rows =
      contactIds.length === 0
        ? []
        : yield* contactAddresses(db, sealed, contactIds);
    const byContact = Map.groupBy(rows, (row) => row.contactId);
    return (contactId: string) =>
      (byContact.get(contactId) ?? []).map((row) => row.address).toSorted();
  });

type StoredSummary = Pick<
  typeof contact.$inferSelect,
  | "company"
  | "id"
  | "name"
  | "nameOverride"
  | "organizationId"
  | "photoUrl"
  | "pinned"
  | "strength"
  | "title"
> & { readonly lastInteractionAt: Date | null };

export const summaries = (
  db: Db,
  sealed: Sealed,
  stored: readonly StoredSummary[]
) =>
  Effect.gen(function* () {
    const opened = yield* sealed.open(Contacts, stored);
    const emailsOf = yield* addressesOf(
      db,
      sealed,
      opened.map((row) => row.id)
    );
    return opened.map(({ nameOverride, organizationId, name, ...row }) => {
      const emails = emailsOf(row.id);
      const email = emails[0] ?? "";
      return {
        summary: {
          ...row,
          id: toContactId(row.id),
          name: displayName({ name, nameOverride }) ?? email,
          email,
          strength: row.strength,
        },
        emails,
      };
    });
  });

const listContacts = (
  db: Db,
  sealed: Sealed,
  owner: Session,
  limit: number
): Effect.Effect<readonly ContactSummary[]> =>
  Effect.gen(function* () {
    const rows = yield* Effect.promise(() =>
      db
        .select(summaryColumns)
        .from(contact)
        .where(and(ownedBy(owner), eq(contact.hidden, false)))
        .orderBy(
          desc(contact.pinned),
          strengthRank(contact.strength),
          sql`${lastInteractionAt()} desc nulls last`,
          contact.id
        )
        .limit(limit)
    );
    return (yield* summaries(db, sealed, rows)).map(({ summary }) => summary);
  });

export const contactList = Effect.gen(function* () {
  const db = yield* Database;
  const sealed = yield* SealedTables;
  return (owner: Session, limit: number) =>
    listContacts(db, sealed, owner, limit);
});
