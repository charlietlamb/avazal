import { expect } from "bun:test";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Layer, Option, TestClock, TestContext } from "effect";
import { contactsByAddress } from "../src/repositories/contacts/contacts";
import { ContactBook, ContactBookLive } from "../src/services/contact-book";
import {
  ContactProjection,
  ContactProjectionLive,
} from "../src/services/contact-projection";
import {
  ContactSearch,
  ContactSearchLive,
} from "../src/services/contact-search";
import {
  insertCalendars,
  insertEvents,
  insertPeopleProfiles,
} from "./sealed-seed";
import {
  contactsOf,
  hoursAgo,
  NOW,
  OWNER,
  person,
  seedMail,
  seedMailbox,
} from "./seed";

const Harness = Layer.mergeAll(
  ContactProjectionLive,
  ContactBookLive,
  ContactSearchLive
).pipe(
  Layer.provideMerge(TestContext.TestContext),
  Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

const CANARY = "quaggacanary";
const canary = (part: string) => `${CANARY}${part}`;
const ADDRESS = `${canary("-addr")}@fund.example`;
const NAME = `Ada ${canary("name")}`;
const ATTENDEE = `${canary("-guest")}@fund.example`;

const TABLES = [
  "contacts",
  "contact_emails",
  "contact_interactions",
  "people_profiles",
  "calendar_calendars",
  "calendar_events",
];

const leaks = Effect.gen(function* () {
  const db = yield* Database;
  const hex = Buffer.from(CANARY).toString("hex");
  const rows = yield* Effect.forEach(TABLES, (table) =>
    Effect.promise(() =>
      db.execute<{ row: string }>(
        sql.raw(`SELECT '${table}' || ': ' || t::text AS row FROM ${table} t`)
      )
    )
  );
  return rows
    .flatMap((result) => result.rows.map((row) => row.row))
    .filter((row) => row.includes(CANARY) || row.includes(hex));
});

it.live(Harness, 60_000)("contacts at rest", (it) => {
  it.effect(
    "stores no personal field in plaintext and reads every one back",
    () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(NOW.getTime());
        const db = yield* Database;
        const sealed = yield* SealedTables;
        const box = yield* seedMailbox("rest", OWNER);
        const owner = {
          organizationId: box.organizationId,
          userId: box.userId,
        };
        const ids = yield* seedMail(box, [
          {
            id: "r1",
            thread: "ra",
            from: OWNER,
            to: `${NAME} <${ADDRESS}>`,
            hoursAgo: 30,
          },
          {
            id: "r2",
            thread: "ra",
            from: `${NAME} <${ADDRESS}>`,
            to: OWNER,
            hoursAgo: 29,
          },
        ]);
        yield* insertCalendars([
          {
            id: `ccal_${box.accountId}`,
            organizationId: box.organizationId,
            accountId: box.accountId,
            googleId: box.email,
            summary: canary("calendar"),
            timeZone: "UTC",
            updatedAt: NOW,
          },
        ]);
        yield* insertEvents([
          {
            id: "cevt_rest",
            organizationId: box.organizationId,
            accountId: box.accountId,
            calendarId: `ccal_${box.accountId}`,
            googleId: "rest-event",
            timeKind: "Timed",
            startsAt: hoursAgo(10),
            endsAt: hoursAgo(9),
            timeZone: "UTC",
            kind: "default",
            availability: "busy",
            status: "confirmed",
            title: canary("title"),
            attendees: [
              person(OWNER, "accepted", true),
              { ...person(ATTENDEE), name: canary("guestname") },
            ],
            organizer: canary("-organizer@fund.example"),
            meetingLink: `https://meet.example/${canary("link")}`,
            private: false,
          },
        ]);
        yield* insertPeopleProfiles([
          {
            accountId: box.accountId,
            organizationId: box.organizationId,
            userId: box.userId,
            resourceName: "people/c1",
            emails: [ADDRESS],
            name: NAME,
            photoUrl: `https://photos.example/${canary("photo")}.png`,
            company: canary("company"),
            title: canary("jobtitle"),
            updatedAt: NOW,
          },
        ]);
        const projection = yield* ContactProjection;
        yield* projection.recordFromMessages(box.accountId, ids);
        yield* projection.recordMeetings(box.accountId);
        const [ada] = (yield* contactsOf(box.userId)).filter(
          (row) => row.name === NAME
        );
        const book = yield* ContactBook;
        yield* book.update(owner, ada?.id ?? "", {
          nameOverride: canary("override"),
        });

        expect(yield* leaks).toEqual([]);

        const detail = yield* book.detail(owner, ada?.id ?? "");
        expect(
          Option.map(detail, (contact) => ({
            name: contact.name,
            emails: contact.emails,
            meetings: contact.meetings.map((meeting) => meeting.title),
          }))
        ).toEqual(
          Option.some({
            name: canary("override"),
            emails: [ADDRESS],
            meetings: [],
          })
        );
        const guest = (yield* contactsOf(box.userId)).find(
          (row) => row.name === canary("guestname")
        );
        const search = yield* ContactSearch;
        const suggest = (query: string) =>
          Effect.map(search.search(owner, query), (found) =>
            found.map(({ id, name, email }) => ({
              id: String(id),
              name,
              email,
            }))
          );
        expect({
          byName: yield* suggest("QUAGGACANARYOVER"),
          byAddress: yield* suggest(canary("-g")),
          guest: guest?.name,
        }).toEqual({
          byName: [
            { id: ada?.id ?? "", name: canary("override"), email: ADDRESS },
          ],
          byAddress: [
            {
              id: guest?.id ?? "",
              name: canary("guestname"),
              email: ATTENDEE,
            },
          ],
          guest: canary("guestname"),
        });
        const known = yield* contactsByAddress(db, sealed, owner, [
          ` ${ADDRESS.toUpperCase()} `,
          "nobody@fund.example",
        ]);
        expect([...known.values()]).toEqual([ada?.id]);
      })
  );
});
