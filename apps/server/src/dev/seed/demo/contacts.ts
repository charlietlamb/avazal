import { contactList } from "@avazal/contacts/repositories/contacts/contact-summaries";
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
import { demoProfiles } from "../../demo-contacts";
import type { DemoContext } from "./context";

const ALL_CONTACTS = 1000;

const PINNED: readonly string[] = [
  external.ana.email,
  external.ingrid.email,
  external.james.email,
];

export const seedContacts = (context: DemoContext) =>
  Effect.gen(function* () {
    const projection = yield* ContactProjection;
    const book = yield* ContactBook;
    yield* projection.backfill(context.mailAccountId);
    yield* projection.recordMeetings(context.mailAccountId);
    yield* (yield* demoProfiles)(context.owner);
    const listed = yield* (yield* contactList)(context.owner, ALL_CONTACTS);
    yield* Effect.forEach(
      listed.filter((summary) => PINNED.includes(summary.email)),
      (summary) => book.update(context.owner, summary.id, { pinned: true }),
      { discard: true }
    );
  }).pipe(Effect.withSpan("DemoSeed.contacts"));

export const ContactsSeedLive = Layer.mergeAll(
  ContactProjectionLive,
  ContactBookLive
);
