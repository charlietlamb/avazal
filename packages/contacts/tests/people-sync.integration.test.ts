import { describe, expect, test } from "bun:test";
import { SealedTables } from "@avazal/crypto/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  contact,
  contactEmail,
  mailAccount,
  peopleProfile,
} from "@avazal/db/schema";
import { GmailFake } from "@avazal/gmail-fake";
import { hasCapability } from "@avazal/schema/deliverability";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { ContactEmails, Contacts } from "../src/repositories/sealed-tables";
import { PeopleSync } from "../src/services/people-sync";
import { connectPeople, runPeople as run } from "./people-harness";
import { updateContact } from "./sealed-seed";
import type { Mailbox } from "./seed";

const history = (box: Mailbox) => [
  {
    id: "m1",
    thread: "t1",
    from: "Ada <ada@acme.example>",
    to: box.email,
    hoursAgo: 5,
  },
  {
    id: "m2",
    thread: "t2",
    from: box.email,
    to: "grace@navy.example",
    hoursAgo: 4,
  },
  {
    id: "m3",
    thread: "t1",
    from: box.email,
    to: "ada@acme.example",
    hoursAgo: 3,
  },
];

const connect = (slug: string, granted: boolean) =>
  connectPeople(slug, granted, history);

const contactsOf = (box: Mailbox) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({
          organizationId: contactEmail.organizationId,
          userId: contactEmail.userId,
          addressLookup: contactEmail.addressLookup,
          address: contactEmail.address,
          id: contact.id,
          name: contact.name,
          nameOverride: contact.nameOverride,
          company: contact.company,
          title: contact.title,
          photoUrl: contact.photoUrl,
        })
        .from(contactEmail)
        .innerJoin(contact, eq(contact.id, contactEmail.contactId))
        .where(eq(contact.userId, box.userId))
    )
  ).pipe(
    Effect.flatMap((rows) =>
      Effect.flatMap(SealedTables, (sealed) =>
        Effect.flatMap(sealed.open(ContactEmails, rows), (emails) =>
          sealed.open(Contacts, emails)
        )
      )
    ),
    Effect.map((rows) =>
      rows
        .map((row) => ({
          address: row.address,
          contactId: row.id,
          name: row.name,
          nameOverride: row.nameOverride,
          company: row.company,
          title: row.title,
          photoUrl: row.photoUrl,
        }))
        .toSorted((a, b) => a.address.localeCompare(b.address))
    )
  );

const profileCount = (box: Mailbox) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ name: peopleProfile.resourceName })
        .from(peopleProfile)
        .where(eq(peopleProfile.accountId, box.accountId))
    )
  ).pipe(Effect.map((rows) => rows.length));

describe("People enrichment", () => {
  test("without the contacts grant sync changes nothing", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const box = yield* connect("people-nogrant", false);
        const before = yield* contactsOf(box);
        yield* fake.people.addConnection({
          name: "Ada Lovelace",
          email: "ada@acme.example",
          title: "Engineer",
        });
        yield* (yield* PeopleSync).sync(box.accountId);
        expect(yield* contactsOf(box)).toEqual(before);
        expect(yield* profileCount(box)).toBe(0);
      })
    ));

  test("enriches existing contacts only and follows every change", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const db = yield* Database;
        const people = yield* PeopleSync;
        const box = yield* connect("people-grant", true);
        const ada = yield* fake.people.addConnection({
          name: "Ada Lovelace",
          email: "ada@acme.example",
          emails: ["ada@acme.example", "ada@home.example"],
          photoUrl: "https://photos.example/ada.png",
          company: "Analytical Engines",
          title: "Engineer",
        });
        yield* fake.people.addOtherContact({
          name: "Grace Hopper",
          email: "grace@navy.example",
        });
        yield* fake.people.addConnection({
          name: "Stranger",
          email: "stranger@nowhere.example",
        });
        const [grace] = (yield* contactsOf(box)).filter(
          (row) => row.address === "grace@navy.example"
        );
        yield* updateContact(grace?.contactId ?? "", box.organizationId, {
          nameOverride: "Amazing Grace",
        });

        yield* people.sync(box.accountId);
        const synced = yield* contactsOf(box);
        expect(synced.map((row) => row.address)).toEqual([
          "ada@acme.example",
          "ada@home.example",
          "grace@navy.example",
        ]);
        expect(synced[0]).toMatchObject({
          name: "Ada Lovelace",
          company: "Analytical Engines",
          title: "Engineer",
          photoUrl: "https://photos.example/ada.png",
        });
        expect(synced[1]?.contactId).toBe(synced[0]?.contactId as string);
        expect(synced[2]).toMatchObject({
          name: "Grace Hopper",
          nameOverride: "Amazing Grace",
        });

        yield* fake.people.updatePerson(ada, { title: "Countess" });
        yield* people.sync(box.accountId);
        expect((yield* contactsOf(box))[0]?.title).toBe("Countess");

        const beforeExpiry = yield* contactsOf(box);
        yield* fake.people.expireTokens();
        yield* people.sync(box.accountId);
        expect(yield* contactsOf(box)).toEqual(beforeExpiry);
        expect(yield* profileCount(box)).toBe(3);

        yield* fake.people.removeOtherContact(ada);
        yield* people.sync(box.accountId);
        const removed = yield* contactsOf(box);
        expect(removed[0]).toMatchObject({
          name: "Ada",
          company: "Acme",
          title: null,
          photoUrl: null,
        });
        expect(removed).toHaveLength(3);

        yield* fake.people.revokeAccess();
        yield* people.sync(box.accountId);
        const [row] = yield* Effect.promise(() =>
          db
            .select({ scope: mailAccount.scope })
            .from(mailAccount)
            .where(eq(mailAccount.id, box.accountId))
        );
        expect(hasCapability(row?.scope ?? null, "contacts")).toBe(false);
        expect(yield* profileCount(box)).toBe(0);
        expect((yield* contactsOf(box))[2]?.name).not.toBe("Grace Hopper");
      })
    ));
});
