import { contactsByAddress } from "@avazal/contacts/repositories/contacts/contacts";
import { Contacts } from "@avazal/contacts/repositories/sealing/sealed-tables";
import { ContactProjection } from "@avazal/contacts/services/contact-projection";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { contact } from "@avazal/db/schema";
import { eq, inArray } from "drizzle-orm";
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
    const byAddress = yield* contactsByAddress(
      db,
      sealed,
      context.owner,
      Object.keys(TITLES)
    );
    const addressOf = new Map(
      [...byAddress].map(([address, id]) => [id as string, address])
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
