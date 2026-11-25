import { contactList } from "@avazal/contacts/repositories/contacts/contact-summaries";
import {
  type ContactProfile,
  contactProfiles,
  notifyContactsChanged,
} from "@avazal/contacts/repositories/contacts/contact-updates";
import {
  ContactProjection,
  ContactProjectionLive,
} from "@avazal/contacts/services/contact-projection";
import { Database } from "@avazal/db/client";
import {
  COMPANIES,
  COMPANY,
  charlie,
  contacts,
  type StoryPerson,
  team,
} from "@avazal/fixtures/story";
import type { ContactSummary } from "@avazal/schema/contacts/contacts";
import type { Session } from "@avazal/schema/principal";
import { DateTime, Effect, Layer } from "effect";
import { demoMailbox } from "./demo-owner";
import { DevSandbox } from "./dev-sandbox";

const ALL_CONTACTS = 1000;

const profileOf = (person: StoryPerson, company: string) =>
  [
    person.email,
    { photoUrl: person.avatar, title: person.title, company },
  ] as const;

const PROFILES: ReadonlyMap<string, ContactProfile> = new Map([
  ...[charlie, ...Object.values(team)].map((person) =>
    profileOf(person, COMPANY.name)
  ),
  ...contacts.map((person) =>
    profileOf(person, COMPANIES[person.employer].name)
  ),
]);

const isStale = (summary: ContactSummary, profile: ContactProfile) =>
  summary.photoUrl !== profile.photoUrl ||
  summary.title !== profile.title ||
  summary.company !== profile.company;

export const demoProfiles = Effect.gen(function* () {
  const db = yield* Database;
  const list = yield* contactList;
  const write = yield* contactProfiles;
  return (owner: Session) =>
    Effect.gen(function* () {
      const stale = (yield* list(owner, ALL_CONTACTS)).flatMap((summary) => {
        const profile = PROFILES.get(summary.email);
        return profile !== undefined && isStale(summary, profile)
          ? [{ id: summary.id, profile }]
          : [];
      });
      if (stale.length === 0) {
        return;
      }
      const now = yield* DateTime.nowAsDate;
      yield* Effect.forEach(
        stale,
        ({ id, profile }) => write(owner, id, profile, now),
        { discard: true }
      );
      yield* Effect.promise(() => notifyContactsChanged(db, owner));
    }).pipe(Effect.withSpan("DemoProfiles.restore"));
});

export const DemoContactProjectionLive = Layer.effect(
  ContactProjection,
  Effect.gen(function* () {
    const projection = yield* ContactProjection;
    if (!(yield* DevSandbox).enabled) {
      return projection;
    }
    const db = yield* Database;
    const restore = yield* demoProfiles;
    const restoreAfter =
      (accountId: string) =>
      <A>(run: Effect.Effect<A>) =>
        Effect.tap(run, () =>
          demoMailbox.pipe(
            Effect.provideService(Database, db),
            Effect.flatMap((mailbox) =>
              mailbox.accountId === accountId ? restore(mailbox) : Effect.void
            ),
            Effect.catchTag("DemoUnavailable", () => Effect.void)
          )
        );
    return ContactProjection.of({
      ...projection,
      backfill: (accountId) =>
        restoreAfter(accountId)(projection.backfill(accountId)),
      recordFromMessages: (accountId, messageIds) =>
        restoreAfter(accountId)(
          projection.recordFromMessages(accountId, messageIds)
        ),
      recordMeetings: (accountId) =>
        restoreAfter(accountId)(projection.recordMeetings(accountId)),
    });
  })
).pipe(Layer.provide(ContactProjectionLive));
