import { contactList } from "@avazal/contacts/repositories/contacts/contact-summaries";
import {
  type ContactProfile,
  contactProfiles,
} from "@avazal/contacts/repositories/contacts/contact-updates";
import {
  ContactBook,
  ContactBookLive,
} from "@avazal/contacts/services/contact-book";
import {
  ContactProjection,
  ContactProjectionLive,
} from "@avazal/contacts/services/contact-projection";
import {
  COMPANIES,
  COMPANY,
  charlie,
  external,
  contacts as storyContacts,
  team,
} from "@avazal/fixtures/story";
import type { ContactSummary } from "@avazal/schema/contacts/contacts";
import { Effect, Layer } from "effect";
import type { DemoContext } from "./context";

const ALL_CONTACTS = 1000;

const PINNED: readonly string[] = [
  external.ana.email,
  external.ingrid.email,
  external.james.email,
];

const PROFILES: ReadonlyMap<string, ContactProfile> = new Map([
  ...[charlie, ...Object.values(team)].map(
    (person) =>
      [
        person.email,
        { photoUrl: person.avatar, title: person.title, company: COMPANY.name },
      ] as const
  ),
  ...storyContacts.map(
    (person) =>
      [
        person.email,
        {
          photoUrl: person.avatar,
          title: person.title,
          company: COMPANIES[person.employer].name,
        },
      ] as const
  ),
]);

const withProfiles = (
  context: DemoContext,
  listed: readonly ContactSummary[]
) =>
  Effect.gen(function* () {
    const write = yield* contactProfiles;
    yield* Effect.forEach(
      listed,
      (summary) => {
        const profile = PROFILES.get(summary.email);
        return profile === undefined
          ? Effect.void
          : write(context.owner, summary.id, profile, context.now);
      },
      { discard: true }
    );
  });

export const seedContacts = (context: DemoContext) =>
  Effect.gen(function* () {
    const projection = yield* ContactProjection;
    const book = yield* ContactBook;
    yield* projection.backfill(context.mailAccountId);
    yield* projection.recordMeetings(context.mailAccountId);
    const listed = yield* (yield* contactList)(context.owner, ALL_CONTACTS);
    yield* withProfiles(context, listed);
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
