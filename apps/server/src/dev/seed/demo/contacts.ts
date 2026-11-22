import {
  ContactEmails,
  Contacts,
} from "@avazal/contacts/repositories/sealing/sealed-tables";
import {
  ContactBook,
  ContactBookLive,
} from "@avazal/contacts/services/contact-book";
import {
  ContactProjection,
  ContactProjectionLive,
} from "@avazal/contacts/services/contact-projection";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { contact, contactEmail } from "@avazal/db/schema";
import { external, type StoryPerson, team } from "@avazal/fixtures/story";
import { and, eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import type { DemoContext } from "./context";

export const STORY_PEOPLE: readonly StoryPerson[] = [
  ...Object.values(team),
  ...Object.values(external),
];

const PINNED: readonly string[] = [
  external.ana.email,
  external.james.email,
  external.ben.email,
];

const enrich = (context: DemoContext) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const { organizationId, userId } = context.owner;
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
      STORY_PEOPLE.map((person) => [person.email, person])
    );
    const rows = emails.flatMap((row) => {
      const person = byAddress.get(row.address);
      return person === undefined
        ? []
        : [
            {
              id: row.contactId,
              organizationId,
              company: person.company,
              title: person.title,
              photoUrl: person.avatar,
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

export const seedContacts = (context: DemoContext) =>
  Effect.gen(function* () {
    const projection = yield* ContactProjection;
    const book = yield* ContactBook;
    yield* projection.backfill(context.mailAccountId);
    yield* projection.recordMeetings(context.mailAccountId);
    yield* enrich(context);
    const contacts = yield* book.list(context.owner);
    yield* Effect.forEach(
      contacts.filter((row) => PINNED.includes(row.email)),
      (row) => book.update(context.owner, row.id, { pinned: true }),
      { discard: true }
    );
  }).pipe(Effect.withSpan("DemoSeed.contacts"));

export const ContactsSeedLive = Layer.mergeAll(
  ContactProjectionLive,
  ContactBookLive
);
