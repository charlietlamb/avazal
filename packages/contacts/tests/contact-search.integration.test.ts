import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import { contact } from "@avazal/db/schema";
import { TestDatabase } from "@avazal/db/testing/test-database";
import type { Strength } from "@avazal/schema/contacts/contacts";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect, Layer, TestClock } from "effect";
import {
  ContactSearch,
  ContactSearchLive,
} from "../src/services/contact-search";
import { insertContactEmails, insertContacts } from "./sealed-seed";
import { seedMailbox } from "./seed";

const Harness = ContactSearchLive.pipe(
  Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

const at = (day: number) => new Date(Date.UTC(2026, 9, day));

interface Seed {
  readonly addresses: readonly string[];
  readonly hidden?: boolean;
  readonly id: string;
  readonly lastEmailedAt?: Date;
  readonly name: string | null;
  readonly strength?: Strength;
}

const searchWith = (slug: string, seeds: readonly Seed[]) =>
  Effect.gen(function* () {
    const box = yield* seedMailbox(slug, `${slug}@acme.test`);
    const owner = { organizationId: box.organizationId, userId: box.userId };
    yield* insertContacts(
      seeds.map((seed) => ({
        id: `cnt_${slug}_${seed.id}`,
        ...owner,
        name: seed.name,
        hidden: seed.hidden ?? false,
        strength: seed.strength ?? "weak",
        lastEmailedAt: seed.lastEmailedAt ?? at(1),
        createdAt: at(1),
        updatedAt: at(1),
      }))
    );
    yield* insertContactEmails(
      seeds.flatMap((seed) =>
        seed.addresses.map((address) => ({
          ...owner,
          address,
          contactId: `cnt_${slug}_${seed.id}`,
        }))
      )
    );
    const search = yield* ContactSearch;
    return (query: string) =>
      Effect.map(search.search(owner, query), (matches) =>
        matches.map((match) => ({
          id: match.id.replace(`cnt_${slug}_`, ""),
          email: match.email,
        }))
      );
  });

const ids = (matches: readonly { readonly id: string }[]) =>
  matches.map((match) => match.id);

it.layer(Harness, 60_000)("ContactSearch refresh", (it) => {
  it.effect(
    "rechecks every 30 seconds but reloads only when contacts or addresses change",
    () =>
      Effect.gen(function* () {
        const search = yield* searchWith("refresh", [
          {
            id: "new",
            name: "Mara New",
            addresses: ["new@x.test"],
            lastEmailedAt: at(9),
          },
          { id: "old", name: "Mara Old", addresses: ["old@x.test"] },
        ]);
        const first = ids(yield* search("mara"));
        const db = yield* Database;
        const [owner] = yield* Effect.promise(() =>
          db
            .update(contact)
            .set({ strength: "strong" })
            .where(eq(contact.id, "cnt_refresh_old"))
            .returning({
              organizationId: contact.organizationId,
              userId: contact.userId,
            })
        );
        yield* TestClock.adjust("31 seconds");
        const unchanged = ids(yield* search("mara"));
        yield* insertContacts([
          {
            id: "cnt_refresh_added",
            organizationId: owner?.organizationId ?? "",
            userId: owner?.userId ?? "",
            name: "Mara Added",
            strength: "weak",
            lastEmailedAt: at(1),
            createdAt: at(2),
            updatedAt: at(2),
          },
        ]);
        yield* TestClock.adjust("31 seconds");
        expect([first, unchanged, ids(yield* search("mara"))]).toEqual([
          ["new", "old"],
          ["new", "old"],
          ["old", "new"],
        ]);
      })
  );
});

it.live(Harness, 60_000)("ContactSearch ranking", (it) => {
  it.effect(
    "ma: exact address, then address prefix, then name prefix, then word prefix",
    () =>
      Effect.gen(function* () {
        const search = yield* searchWith("tiers", [
          { id: "word", name: "Lena Marsh", addresses: ["lena@ink.test"] },
          { id: "name", name: "Maya Chen", addresses: ["chen@northbeam.vc"] },
          { id: "prefix", name: "Sam Ortiz", addresses: ["mark@ortiz.test"] },
          { id: "exact", name: null, addresses: ["ma"] },
          { id: "none", name: "Priya Shah", addresses: ["priya@foundry.co"] },
        ]);
        expect(ids(yield* search("ma"))).toEqual([
          "exact",
          "prefix",
          "name",
          "word",
        ]);
      })
  );

  it.effect("ties break by strength, then by the latest interaction", () =>
    Effect.gen(function* () {
      const search = yield* searchWith("ties", [
        {
          id: "weak-new",
          name: "Mara One",
          addresses: ["one@x.test"],
          lastEmailedAt: at(9),
        },
        {
          id: "strong",
          name: "Mara Two",
          addresses: ["two@x.test"],
          strength: "strong",
        },
        { id: "weak-old", name: "Mara Three", addresses: ["three@x.test"] },
        {
          id: "good",
          name: "Mara Four",
          addresses: ["four@x.test"],
          strength: "good",
        },
      ]);
      expect(ids(yield* search("ma"))).toEqual([
        "strong",
        "good",
        "weak-new",
        "weak-old",
      ]);
    })
  );

  it.effect("hidden contacts never appear", () =>
    Effect.gen(function* () {
      const search = yield* searchWith("hidden", [
        {
          id: "hidden",
          name: "Maya Chen",
          addresses: ["maya@northbeam.vc"],
          hidden: true,
        },
      ]);
      expect(yield* search("maya")).toEqual([]);
    })
  );

  it.effect(
    "a contact with two matching addresses shows once, at its best address",
    () =>
      Effect.gen(function* () {
        const search = yield* searchWith("twice", [
          {
            id: "maya",
            name: "Maya Chen",
            addresses: ["chen@northbeam.vc", "maya@northbeam.vc"],
          },
        ]);
        expect(yield* search("maya@")).toEqual([
          { id: "maya", email: "maya@northbeam.vc" },
        ]);
      })
  );

  it.effect(
    "matching ignores case and surrounding space, and returns at most eight",
    () =>
      Effect.gen(function* () {
        const search = yield* searchWith("many", [
          { id: "maya", name: "Maya Chen", addresses: ["maya@northbeam.vc"] },
          ...Array.from({ length: 12 }, (_, index) => ({
            id: `c${index}`,
            name: `Mo ${index}`,
            addresses: [`m${index}@x.test`],
          })),
        ]);
        expect([
          ids(yield* search("  MAYA ")),
          (yield* search("mo")).length,
          yield* search(""),
        ]).toEqual([["maya"], 8, []]);
      })
  );
});
