import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { contact } from "@avazal/db/schema";
import { encodeHintPayload } from "@avazal/mail/domain/hint-payload";
import { MAIL_EVENTS_CHANNEL } from "@avazal/mail/repositories/sync/events";
import type { ContactPatch } from "@avazal/schema/contacts/contacts";
import type { Session } from "@avazal/schema/principal";
import { and, eq, sql } from "drizzle-orm";
import { Effect } from "effect";
import { ownsContact } from "../../access/contact-policy";
import { Contacts } from "../sealing/sealed-tables";
import type { Db, Sealed } from "../types";

export interface ContactProfile {
  readonly company: string;
  readonly photoUrl: string;
  readonly title: string;
}

const updateContact = (
  db: Db,
  sealed: Sealed,
  owner: Session,
  contactId: string,
  patch: ContactPatch | ContactProfile,
  now: Date
) =>
  Effect.gen(function* () {
    const [values] = yield* sealed.seal(Contacts, [
      { id: contactId, organizationId: owner.organizationId, ...patch },
    ]);
    if (values === undefined) {
      return false;
    }
    const rows = yield* Effect.promise(() =>
      db
        .update(contact)
        .set({ ...values, updatedAt: now })
        .where(and(ownsContact(owner), eq(contact.id, contactId)))
        .returning({ id: contact.id })
    );
    return rows.length > 0;
  });

export const contactUpdates = Effect.gen(function* () {
  const db = yield* Database;
  const sealed = yield* SealedTables;
  return (owner: Session, contactId: string, patch: ContactPatch, now: Date) =>
    updateContact(db, sealed, owner, contactId, patch, now);
});

export const contactProfiles = Effect.gen(function* () {
  const db = yield* Database;
  const sealed = yield* SealedTables;
  return (
    owner: Session,
    contactId: string,
    profile: ContactProfile,
    now: Date
  ) => updateContact(db, sealed, owner, contactId, profile, now);
});

export const notifyContactsChanged = (
  db: Db,
  owner: { readonly organizationId: string; readonly userId: string }
) =>
  db.execute(
    sql`SELECT pg_notify(${MAIL_EVENTS_CHANNEL}, ${encodeHintPayload({
      kind: "contacts",
      organizationId: owner.organizationId,
      userId: owner.userId,
    })})`
  );
