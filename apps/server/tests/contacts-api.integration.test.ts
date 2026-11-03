import { expect } from "bun:test";
import {
  insertContactEmails,
  insertContacts,
  insertInteractionRows,
} from "@avazal/contacts/sealed-seed";
import { Contacts } from "@avazal/contacts/sealed-tables";
import { SealedTables } from "@avazal/crypto/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  contact,
  mailAccount,
  mailThread,
  member,
  user,
} from "@avazal/db/schema";
import type { Strength } from "@avazal/schema/contacts";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { ApiHarness, apiClient } from "./api-client";
import { sealedThreads } from "./sealed-mail";
import { signUpWithSession } from "./worker-harness";

const NOW = new Date("2026-10-21T12:00:00.000Z");
const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000);

interface Owner {
  readonly organizationId: string;
  readonly userId: string;
}

const ownerOf = (slug: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(async () => {
      const [row] = await db
        .select({ userId: user.id, organizationId: member.organizationId })
        .from(user)
        .innerJoin(member, eq(member.userId, user.id))
        .where(eq(user.email, `${slug}@acme.test`));
      if (!row) {
        throw new Error(`${slug} has no organization`);
      }
      return row;
    }).pipe(Effect.scoped)
  );

interface Seed {
  readonly address: string;
  readonly hidden?: boolean;
  readonly id: string;
  readonly lastEmailedHoursAgo: number;
  readonly name: string;
  readonly pinned?: boolean;
  readonly strength: Strength;
}

const seedContacts = (owner: Owner, seeds: readonly Seed[]) =>
  Effect.zipRight(
    insertContacts(
      seeds.map((seed) => ({
        id: seed.id,
        ...owner,
        name: seed.name,
        hidden: seed.hidden ?? false,
        pinned: seed.pinned ?? false,
        strength: seed.strength,
        lastEmailedAt: hoursAgo(seed.lastEmailedHoursAgo),
        createdAt: NOW,
        updatedAt: NOW,
      }))
    ),
    insertContactEmails(
      seeds.map((seed) => ({
        ...owner,
        address: seed.address,
        contactId: seed.id,
      }))
    )
  );

const seedHistory = (owner: Owner, slug: string, address: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const accountId = `macc_${slug}`;
    const threads = yield* sealedThreads(
      accountId,
      ["Contract", "Kickoff"].map((subject, index) => ({
        providerThreadId: `t${index}`,
        subject,
        snippet: "",
      }))
    );
    yield* Effect.promise(async () => {
      await db.insert(mailAccount).values({
        id: accountId,
        organizationId: owner.organizationId,
        userId: owner.userId,
        provider: "gmail",
        email: `${slug}@acme.test`,
        status: "Live",
        createdAt: NOW,
        updatedAt: NOW,
      });
      await db.insert(mailThread).values(
        threads.map((thread, index) => ({
          id: `mthr_${slug}_${index}`,
          organizationId: owner.organizationId,
          accountId,
          providerThreadId: thread.providerThreadId,
          subject: thread.subject,
          snippet: thread.snippet,
          lastMessageAt: hoursAgo(index + 1),
        }))
      );
    });
    const base = { ...owner, address };
    yield* insertInteractionRows([
      {
        ...base,
        kind: "EmailReceived",
        sourceId: "m0",
        threadId: `mthr_${slug}_0`,
        at: hoursAgo(1),
      },
      {
        ...base,
        kind: "EmailSent",
        sourceId: "m1",
        threadId: `mthr_${slug}_1`,
        at: hoursAgo(2),
      },
      {
        ...base,
        kind: "Met",
        sourceId: `cal:${accountId}:evt1`,
        at: hoursAgo(48),
      },
    ]);
  });

const seedUpcoming = (
  owner: Owner,
  slug: string,
  address: string,
  count: number
) =>
  insertInteractionRows(
    Array.from({ length: count }, (_, index) => ({
      ...owner,
      address,
      kind: "Met",
      sourceId: `cal:macc_${slug}:upcoming${index}`,
      at: new Date(Date.now() + (index + 1) * 86_400_000),
    }))
  );

it.live(ApiHarness, 60_000)("contacts api", (it) => {
  it.effect("lists pinned first, then strength, then last interaction", () =>
    Effect.gen(function* () {
      const session = yield* signUpWithSession("lister");
      const owner = yield* ownerOf("lister");
      yield* seedContacts(owner, [
        {
          id: "cnt_weak",
          name: "Wes",
          address: "wes@x.test",
          strength: "weak",
          lastEmailedHoursAgo: 1,
        },
        {
          id: "cnt_strong_old",
          name: "Sol",
          address: "sol@x.test",
          strength: "strong",
          lastEmailedHoursAgo: 50,
        },
        {
          id: "cnt_strong_new",
          name: "Sam",
          address: "sam@x.test",
          strength: "strong",
          lastEmailedHoursAgo: 5,
        },
        {
          id: "cnt_pinned",
          name: "Pia",
          address: "pia@x.test",
          strength: "none",
          lastEmailedHoursAgo: 99,
          pinned: true,
        },
        {
          id: "cnt_hidden",
          name: "Hal",
          address: "hal@x.test",
          strength: "strong",
          lastEmailedHoursAgo: 1,
          hidden: true,
        },
      ]);
      const client = yield* apiClient(session);
      const response = yield* client("/v1/contacts");
      expect(response.status).toBe(200);
      const body = response.body as {
        id: string;
      }[];
      expect(body.map((row) => row.id)).toEqual([
        "cnt_pinned",
        "cnt_strong_new",
        "cnt_strong_old",
        "cnt_weak",
      ]);
    }).pipe(Effect.scoped)
  );

  it.effect("detail returns recent threads and meetings", () =>
    Effect.gen(function* () {
      const session = yield* signUpWithSession("detailer");
      const owner = yield* ownerOf("detailer");
      yield* seedContacts(owner, [
        {
          id: "cnt_ada",
          name: "Ada",
          address: "ada@x.test",
          strength: "good",
          lastEmailedHoursAgo: 1,
        },
      ]);
      yield* seedHistory(owner, "detailer", "ada@x.test");
      yield* seedUpcoming(owner, "detailer", "ada@x.test", 5);
      const client = yield* apiClient(session);
      const response = yield* client("/v1/contacts/cnt_ada");
      expect(response.status).toBe(200);
      const body = response.body as {
        emails: string[];
        meetings: { at: string }[];
        name: string;
        threads: { id: string; subject: string }[];
      };
      expect(body.name).toBe("Ada");
      expect(body.emails).toEqual(["ada@x.test"]);
      expect(body.threads.map((thread) => thread.subject)).toEqual([
        "Contract",
        "Kickoff",
      ]);
      expect(body.meetings.map((meeting) => meeting.at)).toEqual([
        hoursAgo(48).toISOString(),
      ]);
      const other = yield* signUpWithSession("snooper");
      const snoop = yield* (yield* apiClient(other))("/v1/contacts/cnt_ada");
      expect(snoop.status).toBe(404);
    }).pipe(Effect.scoped)
  );

  it.effect("PATCH changes only user-owned fields", () =>
    Effect.gen(function* () {
      const session = yield* signUpWithSession("patcher");
      const owner = yield* ownerOf("patcher");
      yield* seedContacts(owner, [
        {
          id: "cnt_bo",
          name: "Bo",
          address: "bo@x.test",
          strength: "weak",
          lastEmailedHoursAgo: 1,
        },
      ]);
      const client = yield* apiClient(session);
      const patched = yield* client("/v1/contacts/cnt_bo", {
        method: "PATCH",
        body: JSON.stringify({ pinned: true, nameOverride: "Bobby" }),
      });
      expect(patched.status).toBe(204);
      const derived = yield* client("/v1/contacts/cnt_bo", {
        method: "PATCH",
        body: JSON.stringify({ strength: "strong", name: "Robert" }),
      });
      expect(derived.status).toBe(204);
      const [row] = yield* Effect.flatMap(Database, (db) =>
        Effect.promise(() =>
          db.select().from(contact).where(eq(contact.id, "cnt_bo"))
        )
      ).pipe(
        Effect.flatMap((rows) =>
          Effect.flatMap(SealedTables, (sealed) => sealed.open(Contacts, rows))
        )
      );
      expect(row).toMatchObject({
        pinned: true,
        hidden: false,
        nameOverride: "Bobby",
        name: "Bo",
        strength: "weak",
      });
      const hidden = yield* client("/v1/contacts/cnt_bo", {
        method: "PATCH",
        body: JSON.stringify({ hidden: true }),
      });
      expect(hidden.status).toBe(204);
      const list = yield* client("/v1/contacts");
      expect(list.body).toEqual([]);
    }).pipe(Effect.scoped)
  );
});
