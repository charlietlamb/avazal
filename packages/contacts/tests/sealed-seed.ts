import {
  CalendarCalendars,
  CalendarEventsTable,
} from "@avazal/calendar/repositories/sealed-calendar";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  calendarCalendar,
  calendarEvent,
  contact,
  contactEmail,
  contactInteraction,
  peopleProfile,
} from "@avazal/db/schema";
import type { Attendee } from "@avazal/schema/calendar/calendar";
import { eq, type SQL } from "drizzle-orm";
import { Effect } from "effect";
import {
  ContactEmails,
  ContactInteractions,
  Contacts,
  PeopleProfiles,
} from "../src/repositories/sealing/sealed-tables";

type Text = string | null;

export type ContactSeed = Omit<
  typeof contact.$inferInsert,
  "company" | "name" | "nameOverride" | "photoUrl" | "title"
> & {
  readonly company?: Text;
  readonly name?: Text;
  readonly nameOverride?: Text;
  readonly photoUrl?: Text;
  readonly title?: Text;
};

export type ContactEmailSeed = Readonly<
  Record<"address" | "contactId" | "organizationId" | "userId", string>
>;

export type PeopleProfileSeed = Omit<
  typeof peopleProfile.$inferInsert,
  "company" | "emails" | "name" | "photoUrl" | "searchTerms" | "title"
> & {
  readonly company: Text;
  readonly emails: readonly string[];
  readonly name: Text;
  readonly photoUrl: Text;
  readonly title: Text;
};

export type InteractionSeed = Omit<
  typeof contactInteraction.$inferInsert,
  "address" | "addressLookup" | "displayName"
> & { readonly address: string; readonly displayName?: Text };

export type CalendarSeed = Omit<
  typeof calendarCalendar.$inferInsert,
  "summary"
> & {
  readonly summary: string;
};

export type EventSeed = Omit<
  typeof calendarEvent.$inferInsert,
  "attendees" | "meetingLink" | "organizer" | "title"
> & {
  readonly attendees: readonly Attendee[];
  readonly meetingLink?: Text;
  readonly organizer?: Text;
  readonly title: string;
};

const sealedInsert = <A>(
  write: (
    db: typeof Database.Service,
    sealed: typeof SealedTables.Service
  ) => Effect.Effect<A>
) =>
  Effect.flatMap(Database, (db) =>
    Effect.flatMap(SealedTables, (sealed) => write(db, sealed))
  );

export const insertContacts = (rows: readonly ContactSeed[]) =>
  sealedInsert((db, sealed) =>
    Effect.flatMap(sealed.seal(Contacts, rows), (values) =>
      Effect.promise(() => db.insert(contact).values(values))
    )
  );

export const insertContactEmails = (rows: readonly ContactEmailSeed[]) =>
  sealedInsert((db, sealed) =>
    Effect.flatMap(sealed.seal(ContactEmails, rows), (values) =>
      Effect.promise(() => db.insert(contactEmail).values(values))
    )
  );

export const insertPeopleProfiles = (rows: readonly PeopleProfileSeed[]) =>
  sealedInsert((db, sealed) =>
    Effect.flatMap(sealed.seal(PeopleProfiles, rows), (values) =>
      Effect.promise(() => db.insert(peopleProfile).values(values))
    )
  );

export const insertInteractionRows = (rows: readonly InteractionSeed[]) =>
  sealedInsert((db, sealed) =>
    Effect.flatMap(sealed.seal(ContactInteractions, rows), (values) =>
      Effect.promise(() => db.insert(contactInteraction).values(values))
    )
  );

export const insertCalendars = (rows: readonly CalendarSeed[]) =>
  sealedInsert((db, sealed) =>
    Effect.flatMap(sealed.seal(CalendarCalendars, rows), (values) =>
      Effect.promise(() =>
        db.insert(calendarCalendar).values(values).onConflictDoNothing()
      )
    )
  );

export const insertEvents = (rows: readonly EventSeed[]) =>
  sealedInsert((db, sealed) =>
    Effect.flatMap(
      sealed.seal(
        CalendarEventsTable,
        rows.map((row) => ({
          ...row,
          meetingLink: row.meetingLink ?? null,
          organizer: row.organizer ?? null,
        }))
      ),
      (values) => Effect.promise(() => db.insert(calendarEvent).values(values))
    )
  );

export const contactEmailsWhere = (where: SQL | undefined) =>
  sealedInsert((db, sealed) =>
    Effect.flatMap(
      Effect.promise(() => db.select().from(contactEmail).where(where)),
      (rows) => sealed.open(ContactEmails, rows)
    )
  );

export const updateContact = (
  id: string,
  organizationId: string,
  patch: Omit<
    ContactSeed,
    "createdAt" | "id" | "organizationId" | "updatedAt" | "userId"
  >
) =>
  sealedInsert((db, sealed) =>
    Effect.flatMap(
      sealed.seal(Contacts, [{ id, organizationId, ...patch }]),
      ([values]) =>
        Effect.promise(() =>
          db
            .update(contact)
            .set({ ...values })
            .where(eq(contact.id, id))
        )
    )
  );
