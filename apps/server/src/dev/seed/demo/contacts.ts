import { setContactProfiles } from "@avazal/contacts/repositories/contacts/contact-profiles";
import {
  ContactBook,
  ContactBookLive,
} from "@avazal/contacts/services/contact-book";
import {
  ContactProjection,
  ContactProjectionLive,
} from "@avazal/contacts/services/contact-projection";
import { external, team } from "@avazal/fixtures/story";
import { Effect, Layer } from "effect";
import type { DemoContext } from "./context";

const PROFILES = [...Object.values(team), ...Object.values(external)].map(
  (person) => ({
    email: person.email,
    company: person.company,
    title: person.title,
    photoUrl: person.avatar,
  })
);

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
    yield* setContactProfiles(context.owner, PROFILES);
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
