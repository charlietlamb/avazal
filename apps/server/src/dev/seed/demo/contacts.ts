import {
  ContactBook,
  ContactBookLive,
} from "@avazal/contacts/services/contact-book";
import {
  ContactProjection,
  ContactProjectionLive,
} from "@avazal/contacts/services/contact-projection";
import { external } from "@avazal/fixtures/story";
import { Effect, Layer } from "effect";
import type { DemoContext } from "./context";

const PINNED: readonly string[] = [
  external.ana.email,
  external.james.email,
  external.ben.email,
];

export const seedContacts = (context: DemoContext) =>
  Effect.gen(function* () {
    const projection = yield* ContactProjection;
    const book = yield* ContactBook;
    yield* projection.backfill(context.mailAccountId);
    yield* projection.recordMeetings(context.mailAccountId);
    const contacts = yield* book.list(context.owner);
    yield* Effect.forEach(
      contacts.filter((contact) => PINNED.includes(contact.email)),
      (contact) => book.update(context.owner, contact.id, { pinned: true }),
      { discard: true }
    );
  }).pipe(Effect.withSpan("DemoSeed.contacts"));

export const ContactsSeedLive = Layer.mergeAll(
  ContactProjectionLive,
  ContactBookLive
);
