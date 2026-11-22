import { expect } from "bun:test";
import { CryptoMemoryKmsLive } from "@avazal/crypto/layers";
import { Database } from "@avazal/db/client";
import { contact, contactEmail, mailMessage } from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { TestDatabase } from "@avazal/testing/test-database";
import { eq } from "drizzle-orm";
import { Effect, Layer, TestClock, TestContext } from "effect";
import {
  ContactProjection,
  ContactProjectionLive,
} from "../../src/services/contact-projection";
import { contactEmailsWhere, updateContact } from "../sealed-seed";
import {
  contactsOf,
  interactionCount,
  type Mailbox,
  NOW,
  seedMail,
  seedMailbox,
} from "../seed";

const Harness = ContactProjectionLive.pipe(
  Layer.provideMerge(TestContext.TestContext),
  Layer.provideMerge(CryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

const OLIVE = "Olive Owner <olive@acme.test>";
const MAYA = "Maya Chen <maya@fund.example>";

const conversation = (box: Mailbox, prefix: string) =>
  seedMail(box, [
    {
      id: `${prefix}1`,
      thread: `${prefix}a`,
      from: OLIVE,
      to: MAYA,
      cc: "Sam <sam@acme.test>",
      hoursAgo: 100,
    },
    {
      id: `${prefix}2`,
      thread: `${prefix}a`,
      from: MAYA,
      to: OLIVE,
      hoursAgo: 99,
    },
    {
      id: `${prefix}3`,
      thread: `${prefix}b`,
      from: OLIVE,
      to: MAYA,
      hoursAgo: 50,
    },
    {
      id: `${prefix}4`,
      thread: `${prefix}b`,
      from: MAYA,
      to: OLIVE,
      hoursAgo: 48,
    },
    {
      id: `${prefix}5`,
      thread: `${prefix}c`,
      from: OLIVE,
      to: MAYA,
      hoursAgo: 20,
    },
    {
      id: `${prefix}6`,
      thread: `${prefix}c`,
      from: MAYA,
      to: OLIVE,
      hoursAgo: 17,
    },
    {
      id: `${prefix}7`,
      thread: `${prefix}d`,
      from: "Cold <cold@pitch.example>",
      to: OLIVE,
      hoursAgo: 5,
    },
    {
      id: `${prefix}8`,
      thread: `${prefix}e`,
      from: "noreply@shop.example",
      to: OLIVE,
      hoursAgo: 4,
    },
    {
      id: `${prefix}9`,
      thread: `${prefix}f`,
      from: "News <news@digest.example>",
      to: OLIVE,
      hoursAgo: 3,
      headers: { "list-unsubscribe": "<mailto:u@digest.example>" },
    },
    {
      id: `${prefix}10`,
      thread: `${prefix}f`,
      from: OLIVE,
      to: "news@digest.example",
      hoursAgo: 2,
    },
  ]);

const summary = (rows: Effect.Effect.Success<ReturnType<typeof contactsOf>>) =>
  rows.map((row) => ({
    name: row.name,
    company: row.company,
    internal: row.internal,
    threadCount: row.threadCount,
    typicalReplyHours: row.typicalReplyHours,
    lastEmailedAt: row.lastEmailedAt,
  }));

it.live(Harness, 60_000)("ContactProjection", (it) => {
  it.effect("builds contacts only for people the user wrote to", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW.getTime());
      const box = yield* seedMailbox("olive", "olive@acme.test");
      const ids = yield* conversation(box, "o");
      const projection = yield* ContactProjection;
      yield* projection.recordFromMessages(box.accountId, ids);

      expect(summary(yield* contactsOf(box.userId))).toEqual([
        {
          name: "Maya Chen",
          company: "Fund",
          internal: false,
          threadCount: 3,
          typicalReplyHours: 2,
          lastEmailedAt: new Date(NOW.getTime() - 17 * 3_600_000),
        },
        {
          name: "Sam",
          company: "Acme",
          internal: true,
          threadCount: 1,
          typicalReplyHours: null,
          lastEmailedAt: new Date(NOW.getTime() - 100 * 3_600_000),
        },
      ]);
    })
  );

  it.effect("is idempotent and never overwrites user-owned fields", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW.getTime());
      const box = yield* seedMailbox("idem", "olive@acme.test");
      const ids = yield* conversation(box, "i");
      const projection = yield* ContactProjection;
      yield* projection.recordFromMessages(box.accountId, ids);
      const interactions = yield* interactionCount(box.userId);
      const [maya] = yield* contactsOf(box.userId);
      yield* updateContact(maya?.id ?? "", box.organizationId, {
        pinned: true,
        hidden: true,
        nameOverride: "Maya (Fund)",
        company: "Fund Capital",
        title: "Partner",
        photoUrl: "/maya.webp",
      });
      yield* projection.recordFromMessages(box.accountId, ids);
      yield* projection.recompute([maya?.id ?? ""]);
      const [again] = yield* contactsOf(box.userId);

      expect({
        interactions: yield* interactionCount(box.userId),
        contacts: (yield* contactsOf(box.userId)).length,
        owned: {
          pinned: again?.pinned,
          hidden: again?.hidden,
          nameOverride: again?.nameOverride,
          company: again?.company,
          title: again?.title,
          photoUrl: again?.photoUrl,
        },
      }).toEqual({
        interactions,
        contacts: 2,
        owned: {
          pinned: true,
          hidden: true,
          nameOverride: "Maya (Fund)",
          company: "Fund Capital",
          title: "Partner",
          photoUrl: "/maya.webp",
        },
      });
    })
  );

  it.effect("keeps contacts private to each user in an organization", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW.getTime());
      const olive = yield* seedMailbox("scoped", "olive@acme.test");
      const mate = yield* seedMailbox(
        "scoped-mate",
        "mate@acme.test",
        olive.organizationId
      );
      const ids = yield* conversation(olive, "s");
      yield* (yield* ContactProjection).recordFromMessages(
        olive.accountId,
        ids
      );

      expect({
        olive: (yield* contactsOf(olive.userId)).length,
        mate: (yield* contactsOf(mate.userId)).length,
      }).toEqual({ olive: 2, mate: 0 });
    })
  );

  it.effect("backfills an account's existing mail", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW.getTime());
      const box = yield* seedMailbox("backfill", "olive@acme.test");
      yield* conversation(box, "b");
      const backfilled = yield* (yield* ContactProjection).backfill(
        box.accountId
      );

      expect({
        backfilled,
        contacts: (yield* contactsOf(box.userId)).map((row) => row.name),
      }).toEqual({ backfilled: 10, contacts: ["Maya Chen", "Sam"] });
    })
  );
  it.effect("merges two addresses into one contact by hand", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW.getTime());
      const db = yield* Database;
      const box = yield* seedMailbox("merge", "olive@acme.test");
      const ids = [
        ...(yield* conversation(box, "m")),
        ...(yield* seedMail(box, [
          {
            id: "m11",
            thread: "mg",
            from: OLIVE,
            to: "Maya Chen <maya.chen@gmail.com>",
            hoursAgo: 10,
          },
        ])),
      ];
      const projection = yield* ContactProjection;
      yield* projection.recordFromMessages(box.accountId, ids);
      const byAddress = new Map(
        (yield* contactEmailsWhere(eq(contactEmail.userId, box.userId))).map(
          (row) => [row.address, row.contactId]
        )
      );
      const work = byAddress.get("maya@fund.example") ?? "";
      yield* Effect.promise(() =>
        db.update(contact).set({ pinned: true }).where(eq(contact.id, work))
      );
      yield* projection.merge(work, byAddress.get("maya.chen@gmail.com") ?? "");
      const emails = yield* contactEmailsWhere(
        eq(contactEmail.contactId, work)
      );
      const maya = (yield* contactsOf(box.userId)).find(
        (row) => row.id === work
      );

      expect({
        contacts: (yield* contactsOf(box.userId)).length,
        addresses: emails.map((row) => row.address).toSorted(),
        threadCount: maya?.threadCount,
        pinned: maya?.pinned,
      }).toEqual({
        contacts: 2,
        addresses: ["maya.chen@gmail.com", "maya@fund.example"],
        threadCount: 4,
        pinned: true,
      });
    })
  );
  it.effect("ignores unsent drafts", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW.getTime());
      const box = yield* seedMailbox("drafts", "olive@acme.test");
      const ids = yield* seedMail(box, [
        {
          id: "d1",
          thread: "da",
          from: OLIVE,
          to: "Dee <dee@draft.example>",
          hoursAgo: 1,
          labels: ["DRAFT"],
        },
      ]);
      yield* (yield* ContactProjection).recordFromMessages(box.accountId, ids);

      expect(yield* contactsOf(box.userId)).toEqual([]);
    })
  );

  it.effect("refreshes interactions when a message is resynced", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW.getTime());
      const db = yield* Database;
      const box = yield* seedMailbox("resync", "olive@acme.test");
      const ids = yield* conversation(box, "r");
      const projection = yield* ContactProjection;
      yield* projection.recordFromMessages(box.accountId, ids);
      const moved = new Date(NOW.getTime() - 14 * 3_600_000);
      yield* Effect.promise(() =>
        db
          .update(mailMessage)
          .set({ internalDate: moved })
          .where(eq(mailMessage.id, `mmsg_${box.accountId}_r6`))
      );
      yield* projection.recordFromMessages(box.accountId, [
        `mmsg_${box.accountId}_r6`,
      ]);
      const [maya] = yield* contactsOf(box.userId);

      expect(maya?.lastEmailedAt).toEqual(moved);
    })
  );

  it.effect("backfills the mailbox on the first projection", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW.getTime());
      const box = yield* seedMailbox("first", "olive@acme.test");
      const ids = yield* conversation(box, "f");
      yield* (yield* ContactProjection).recordFromMessages(
        box.accountId,
        ids.slice(-1)
      );

      expect((yield* contactsOf(box.userId)).map((row) => row.name)).toEqual([
        "Maya Chen",
        "Sam",
      ]);
    })
  );
});
