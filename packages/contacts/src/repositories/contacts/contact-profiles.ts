import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { contact, contactEmail } from "@avazal/db/schema";
import type { Session } from "@avazal/schema/principal";
import { and, eq } from "drizzle-orm";
import { Effect } from "effect";
import { ContactEmails, Contacts } from "../sealing/sealed-tables";

export interface ContactProfile {
  readonly company: string;
  readonly email: string;
  readonly photoUrl: string;
  readonly title: string;
}

export const setContactProfiles = (
  owner: Session,
  profiles: readonly ContactProfile[]
) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const { organizationId, userId } = owner;
    const emails = yield* sealed.open(
      ContactEmails,
      yield* Effect.promise(() =>
        db
          .select()
          .from(contactEmail)
          .where(
            and(
              eq(contactEmail.organizationId, organizationId),
              eq(contactEmail.userId, userId)
            )
          )
      )
    );
    const byAddress = new Map(
      profiles.map((profile) => [profile.email, profile])
    );
    const rows = emails.flatMap((row) => {
      const profile = byAddress.get(row.address);
      return profile === undefined
        ? []
        : [
            {
              id: row.contactId,
              organizationId,
              company: profile.company,
              title: profile.title,
              photoUrl: profile.photoUrl,
            },
          ];
    });
    const values = yield* sealed.seal(Contacts, rows);
    yield* Effect.forEach(
      values,
      ({ id, ...profile }) =>
        Effect.promise(() =>
          db.update(contact).set(profile).where(eq(contact.id, id))
        ),
      { discard: true }
    );
  });
