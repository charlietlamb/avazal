import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { contact } from "@avazal/db/schema";
import { Contacts } from "@avazal/contacts/repositories/sealing/sealed-tables";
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
  contacts as storyContacts,
  external,
  team,
} from "@avazal/fixtures/story";
import type { ContactSummary } from "@avazal/schema/contacts/contacts";
import { eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import type { DemoContext } from "./context";

const PINNED: readonly string[] = [
  external.ana.email,
  external.ingrid.email,
  external.james.email,
];

interface Profile {
  readonly company: string;
  readonly photoUrl: string;
  readonly title: string;
}

const PROFILES: ReadonlyMap<string, Profile> = new Map([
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
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const rows = yield* sealed.seal(
      Contacts,
      listed.flatMap((summary) => {
        const profile = PROFILES.get(summary.email);
        return profile === undefined
          ? []
          : [
              {
                id: summary.id,
                organizationId: context.owner.organizationId,
                ...profile,
              },
            ];
      })
    );
    yield* Effect.forEach(
      rows,
      ({ id, photoUrl, title, company }) =>
        Effect.promise(() =>
          db
            .update(contact)
            .set({ photoUrl, title, company })
            .where(eq(contact.id, id))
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
    const listed = yield* book.list(context.owner);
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
