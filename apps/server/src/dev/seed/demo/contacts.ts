import {
  ContactEmails,
  Contacts,
} from "@avazal/contacts/repositories/sealing/sealed-tables";
import {
  ContactProjection,
  ContactProjectionLive,
} from "@avazal/contacts/services/contact-projection";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { contact, contactEmail } from "@avazal/db/schema";
import { and, eq, inArray } from "drizzle-orm";
import { Effect } from "effect";
import type { DemoContext } from "./context";
import { external, TITLES } from "./story";

const PINNED: readonly string[] = [
  external.ana.email,
  external.james.email,
  external.ben.email,
];

export const seedContacts = (context: DemoContext) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const projection = yield* ContactProjection;
    yield* projection.backfill(context.mailAccountId);
    yield* projection.recordMeetings(context.mailAccountId);
    const emails = yield* Effect.promise(() =>
      db
        .select()
        .from(contactEmail)
        .where(
          and(
            eq(contactEmail.organizationId, context.owner.organizationId),
            eq(contactEmail.userId, context.owner.userId)
          )
        )
    ).pipe(Effect.flatMap((stored) => sealed.open(ContactEmails, stored)));
    const addressOf = new Map(
      emails.map((row) => [row.contactId as string, row.address])
    );
    const rows = yield* Effect.promise(() =>
      db
        .select()
        .from(contact)
        .where(inArray(contact.id, [...addressOf.keys()]))
    ).pipe(Effect.flatMap((stored) => sealed.open(Contacts, stored)));
    yield* Effect.forEach(rows, (row) =>
      Effect.gen(function* () {
        const address = addressOf.get(row.id) ?? "";
        const facts = TITLES[address];
        const [values] = yield* sealed.seal(Contacts, [
          {
            ...row,
            company: facts?.company ?? row.company,
            title: facts?.title ?? row.title,
          },
        ]);
        yield* Effect.promise(() =>
          db
            .update(contact)
            .set({ ...values, pinned: PINNED.includes(address) })
            .where(eq(contact.id, row.id))
        );
      })
    );
  }).pipe(Effect.withSpan("DemoSeed.contacts"));

export const ContactsSeedLive = ContactProjectionLive;
