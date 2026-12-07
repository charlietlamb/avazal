import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto";
import { contact, member } from "@avazal/db/schema";
import { seedMember, seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import type { Member } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { eq, type SQL, sql } from "drizzle-orm";
import { Effect, Layer, Option, TestContext } from "effect";
import { contactPolicy } from "../../src/access/contact-policy";
import { ContactBook, ContactBookLive } from "../../src/services/contact-book";
import { insertContacts } from "../sealed-seed";

const Harness = ContactBookLive.pipe(
  Layer.provideMerge(TestContext.TestContext),
  Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

const AT = new Date("2026-11-01T00:00:00.000Z");

const contactOf = (owner: Member, id: string) => ({
  id,
  organizationId: owner.organizationId,
  userId: owner.userId,
  name: `Name of ${id}`,
  strength: "weak" as const,
  createdAt: AT,
  updatedAt: AT,
});

const seed = (slug: string) =>
  Effect.gen(function* () {
    const owner = yield* seedOrganization(`${slug}_owner`);
    const peer = yield* seedMember(owner.organizationId, `${slug}_peer`);
    const outsider = yield* seedOrganization(`${slug}_outsider`);
    const mine = `cnt_${slug}_mine`;
    const peers = `cnt_${slug}_peers`;
    yield* insertContacts([contactOf(owner, mine), contactOf(peer, peers)]);
    return { owner, peer, outsider, mine, peers };
  });

const truth = (predicate: SQL) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.execute<{ value: boolean }>(sql`select (${predicate}) as value`)
    )
  ).pipe(Effect.map(({ rows }) => rows[0]?.value === true));

const manages = (viewer: Member, id: string) =>
  truth(contactPolicy.native(viewer, sql`${id}`).manage);

const removeOwner = (removed: Member, successor: Member) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(async () => {
      await db
        .update(member)
        .set({ role: "owner" })
        .where(eq(member.id, successor.memberId));
      await db.delete(member).where(eq(member.id, removed.memberId));
    })
  );

it.layer(Harness)("contact policy", (test) => {
  test.effect("only the owner manages a contact natively", () =>
    Effect.gen(function* () {
      const { owner, peer, outsider, mine, peers } = yield* seed("native");
      expect(yield* manages(owner, mine)).toBe(true);
      expect(yield* manages(owner, peers)).toBe(false);
      expect(yield* manages(peer, mine)).toBe(false);
      expect(yield* manages(peer, peers)).toBe(true);
      expect(yield* manages(outsider, mine)).toBe(false);
      expect(yield* manages(owner, "cnt_native_missing")).toBe(false);
    })
  );

  test.effect(
    "a member of another org with the same user id gets nothing",
    () =>
      Effect.gen(function* () {
        const { owner, outsider, mine } = yield* seed("tenant");
        const crossOrg: Member = {
          ...owner,
          organizationId: outsider.organizationId,
        };
        expect(yield* manages(crossOrg, mine)).toBe(false);
      })
  );

  test.effect(
    "a contact whose owner left the org is neither live nor native",
    () =>
      Effect.gen(function* () {
        const { owner, peer, mine, peers } = yield* seed("left");
        expect(yield* truth(contactPolicy.live(sql`${mine}`))).toBe(true);
        yield* removeOwner(owner, peer);
        expect(yield* truth(contactPolicy.live(sql`${mine}`))).toBe(false);
        expect(yield* manages(owner, mine)).toBe(false);
        expect(yield* truth(contactPolicy.live(sql`${peers}`))).toBe(true);
        expect(yield* manages(peer, peers)).toBe(true);
      })
  );

  test.effect("organization is the contact's own org, null when missing", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const { owner, mine } = yield* seed("org");
      const { rows } = yield* Effect.promise(() =>
        db.execute<{ found: string | null; missing: string | null }>(
          sql`select ${contactPolicy.organization(sql`${mine}`)} as found, ${contactPolicy.organization(sql`${"cnt_org_missing"}`)} as missing`
        )
      );
      expect(rows).toEqual([{ found: owner.organizationId, missing: null }]);
    })
  );

  test.effect("the predicates correlate with an outer contacts table", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const { owner, peer, mine, peers } = yield* seed("outer");
      const visibleTo = (viewer: Member) =>
        Effect.promise(() =>
          db
            .select({ id: contact.id })
            .from(contact)
            .where(contactPolicy.native(viewer, contact.id).manage)
        ).pipe(Effect.map((rows) => rows.map((row) => row.id)));
      expect(yield* visibleTo(owner)).toEqual([mine]);
      expect(yield* visibleTo(peer)).toEqual([peers]);
    })
  );

  test.effect("a peer can't list, open or edit the owner's contact", () =>
    Effect.gen(function* () {
      const book = yield* ContactBook;
      const { owner, peer, mine, peers } = yield* seed("book");
      const listed = yield* book.list(peer);
      expect(listed.map((summary) => String(summary.id))).toEqual([peers]);
      expect(Option.isNone(yield* book.detail(peer, mine))).toBe(true);
      expect(yield* book.update(peer, mine, { pinned: true })).toBe(false);
      const ownerView = yield* book.detail(owner, mine);
      expect(Option.map(ownerView, (detail) => detail.pinned)).toEqual(
        Option.some(false)
      );
      expect(yield* book.update(owner, mine, { pinned: true })).toBe(true);
    })
  );
});
