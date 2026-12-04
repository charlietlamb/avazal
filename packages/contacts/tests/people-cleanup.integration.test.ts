import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import {
  contactEmail,
  googleSyncState,
  peopleProfile,
} from "@avazal/db/schema";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect, Layer, TestClock, TestContext } from "effect";
import type { ContactJob } from "../src/domain/jobs";
import { ContactJobs } from "../src/services/contact-jobs";
import {
  ContactProjection,
  ContactProjectionLive,
} from "../src/services/contact-projection";
import {
  PeopleCleanup,
  PeopleCleanupLive,
} from "../src/services/people-cleanup";
import {
  contactEmailsWhere,
  insertContactEmails,
  insertPeopleProfiles,
  updateContact,
} from "./sealed-seed";
import {
  contactsOf,
  interactionCount,
  type Mailbox,
  NOW,
  OWNER,
  seedMail,
  seedMailbox,
} from "./seed";

const enqueued: ContactJob[] = [];

const Harness = PeopleCleanupLive.pipe(
  Layer.provideMerge(ContactProjectionLive),
  Layer.provideMerge(
    Layer.succeed(
      ContactJobs,
      ContactJobs.of({
        enqueue: (job) => Effect.sync(() => enqueued.push(job)),
      })
    )
  ),
  Layer.provideMerge(TestContext.TestContext),
  Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

const ADA = "ada@acme.example";
const ADA_HOME = "ada@home.example";
const GRACE = "grace@navy.example";

const seedHistory = (box: Mailbox) =>
  Effect.gen(function* () {
    yield* seedMail(box, [
      {
        id: "p1",
        thread: "pa",
        from: `Ada <${ADA}>`,
        to: OWNER,
        hoursAgo: 5,
      },
      { id: "p2", thread: "pa", from: OWNER, to: ADA, hoursAgo: 4 },
      {
        id: "p3",
        thread: "pb",
        from: OWNER,
        to: `Grace <${GRACE}>`,
        hoursAgo: 3,
      },
    ]);
    yield* (yield* ContactProjection).backfill(box.accountId);
  });

const seedPeople = (box: Mailbox, contactId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const owner = {
      organizationId: box.organizationId,
      userId: box.userId,
    };
    yield* updateContact(contactId, box.organizationId, {
      name: "Ada Lovelace",
      company: "Analytical Engines",
      title: "Engineer",
      photoUrl: "https://photos.example/ada.png",
    });
    yield* insertContactEmails([{ ...owner, address: ADA_HOME, contactId }]);
    yield* insertPeopleProfiles([
      {
        ...owner,
        accountId: box.accountId,
        resourceName: "people/c1",
        emails: [ADA, ADA_HOME],
        name: "Ada Lovelace",
        company: "Analytical Engines",
        title: "Engineer",
        photoUrl: "https://photos.example/ada.png",
        updatedAt: NOW,
      },
    ]);
    yield* Effect.promise(() =>
      db.insert(googleSyncState).values({
        accountId: box.accountId,
        organizationId: box.organizationId,
        resource: "people:connections",
        cursor: { syncToken: "token" },
        updatedAt: NOW,
      })
    );
  });

const peopleRows = (box: Mailbox) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(async () => ({
      profiles: await db
        .select({ name: peopleProfile.resourceName })
        .from(peopleProfile)
        .where(eq(peopleProfile.accountId, box.accountId)),
      states: await db
        .select({ resource: googleSyncState.resource })
        .from(googleSyncState)
        .where(eq(googleSyncState.accountId, box.accountId)),
    }))
  );

const addressesOf = (contactId: string) =>
  Effect.map(
    contactEmailsWhere(eq(contactEmail.contactId, contactId)),
    (rows) => rows.map((row) => row.address).toSorted()
  );

it.live(Harness, 60_000)("forgetting Google People data", (it) => {
  it.effect(
    "clears People fields and links, keeping contacts and their history",
    () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(NOW.getTime());
        const box = yield* seedMailbox("people-forget", OWNER);
        yield* seedHistory(box);
        const contactsBefore = yield* contactsOf(box.userId);
        const ada = contactsBefore.find((row) => row.name === "Ada");
        const adaId = ada?.id ?? "missing";
        const interactions = yield* interactionCount(box.userId);
        yield* seedPeople(box, adaId);

        const cleanup = yield* PeopleCleanup;
        enqueued.length = 0;
        expect(yield* cleanup.sweep()).toBe(1);
        expect(enqueued).toEqual([
          { _tag: "ForgetPeople", accountId: box.accountId },
        ] as unknown as ContactJob[]);

        yield* cleanup.forget(box.accountId);

        expect(yield* contactsOf(box.userId)).toEqual(
          contactsBefore.map((row) => ({
            ...row,
            updatedAt: expect.anything() as unknown as Date,
          }))
        );
        expect(yield* addressesOf(adaId)).toEqual([ADA]);
        expect(yield* interactionCount(box.userId)).toBe(interactions);
        const left = yield* peopleRows(box);
        expect(left.profiles).toEqual([]);
        expect(left.states.map((row) => row.resource)).not.toContain(
          "people:connections"
        );
        expect(yield* cleanup.sweep()).toBe(0);
      })
  );

  it.effect("keeps the only address of a contact with no history left", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW.getTime());
      const box = yield* seedMailbox("people-only", OWNER);
      yield* seedHistory(box);
      const contacts = yield* contactsOf(box.userId);
      const adaId = contacts.find((row) => row.name === "Ada")?.id ?? "missing";
      const db = yield* Database;
      yield* Effect.promise(() =>
        db.delete(contactEmail).where(eq(contactEmail.contactId, adaId))
      );
      const owner = { organizationId: box.organizationId, userId: box.userId };
      yield* insertContactEmails([
        { ...owner, address: ADA_HOME, contactId: adaId },
      ]);
      yield* updateContact(adaId, box.organizationId, {
        nameOverride: "Countess",
      });
      yield* insertPeopleProfiles([
        {
          ...owner,
          accountId: box.accountId,
          resourceName: "otherContacts/c2",
          emails: [ADA_HOME],
          name: null,
          company: null,
          title: null,
          photoUrl: "https://photos.example/ada.png",
          updatedAt: NOW,
        },
      ]);

      yield* (yield* PeopleCleanup).forget(box.accountId);

      expect(yield* addressesOf(adaId)).toEqual([ADA_HOME]);
      expect((yield* peopleRows(box)).profiles).toEqual([]);
    })
  );
});
