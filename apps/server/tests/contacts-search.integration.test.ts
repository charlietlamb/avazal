import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { contact, contactEmail, member, user } from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { ApiHarness, apiClient } from "./api-client";
import { signUpWithSession } from "./worker-harness";

const NOW = new Date("2026-10-21T12:00:00.000Z");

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
    })
  );

interface Seed {
  readonly addresses: readonly string[];
  readonly hidden?: boolean;
  readonly id: string;
  readonly name: string | null;
  readonly strength?: string;
}

const seedContacts = (
  owner: { readonly organizationId: string; readonly userId: string },
  seeds: readonly Seed[]
) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(async () => {
      await db.insert(contact).values(
        seeds.map((seed) => ({
          id: seed.id,
          ...owner,
          name: seed.name,
          hidden: seed.hidden ?? false,
          strength: seed.strength ?? "weak",
          lastEmailedAt: NOW,
          createdAt: NOW,
          updatedAt: NOW,
        }))
      );
      await db.insert(contactEmail).values(
        seeds.flatMap((seed) =>
          seed.addresses.map((address) => ({
            ...owner,
            address,
            contactId: seed.id,
          }))
        )
      );
    })
  );

it.live(ApiHarness, 60_000)("contacts search api", (it) => {
  it.effect(
    "ranks the caller's own visible contacts and never shows anyone else's",
    () =>
      Effect.gen(function* () {
        const session = yield* signUpWithSession("searcher");
        yield* signUpWithSession("neighbour");
        const owner = yield* ownerOf("searcher");
        const neighbour = yield* ownerOf("neighbour");
        yield* seedContacts(owner, [
          {
            id: "cnt_maya",
            name: "Maya Chen",
            addresses: ["maya@northbeam.vc", "chen@northbeam.vc"],
            strength: "strong",
          },
          { id: "cnt_lena", name: "Lena Marsh", addresses: ["lena@ink.test"] },
          { id: "cnt_mark", name: null, addresses: ["mark@ortiz.test"] },
          {
            id: "cnt_hidden",
            name: "Mallory Hidden",
            addresses: ["mallory@hidden.test"],
            hidden: true,
          },
          { id: "cnt_odd", name: "Pct 100%", addresses: ["ma_x@odd.test"] },
        ]);
        yield* seedContacts(neighbour, [
          {
            id: "cnt_theirs",
            name: "Max Theirs",
            addresses: ["max@theirs.test"],
          },
        ]);
        const call = yield* apiClient(session);
        const search = (q: string) =>
          Effect.map(
            call(`/v1/contacts/search?q=${encodeURIComponent(q)}`),
            (response) => ({
              status: response.status,
              emails: (
                response.body as readonly { readonly email: string }[]
              ).map((suggestion) => suggestion.email),
            })
          );
        expect(yield* search("ma")).toEqual({
          status: 200,
          emails: [
            "maya@northbeam.vc",
            "mark@ortiz.test",
            "ma_x@odd.test",
            "lena@ink.test",
          ],
        });
        expect(yield* search("MAYA@northbeam.vc")).toEqual({
          status: 200,
          emails: ["maya@northbeam.vc"],
        });
        expect(yield* search("marsh")).toEqual({
          status: 200,
          emails: ["lena@ink.test"],
        });
        expect(yield* search("ma%")).toEqual({ status: 200, emails: [] });
        expect(yield* search("mallory")).toEqual({ status: 200, emails: [] });
        expect(yield* search("max")).toEqual({ status: 200, emails: [] });
      }).pipe(Effect.scoped)
  );

  it.effect(
    "finds a weak exact address and other people past a contact with many matching addresses",
    () =>
      Effect.gen(function* () {
        const session = yield* signUpWithSession("crowded");
        const owner = yield* ownerOf("crowded");
        yield* seedContacts(owner, [
          {
            id: "cnt_bulk",
            name: "Bulk Sender",
            addresses: Array.from(
              { length: 70 },
              (_, index) => `sam@x.test.${index}.example`
            ),
            strength: "strong",
          },
          { id: "cnt_exact", name: "Exact Sam", addresses: ["sam@x.test"] },
          { id: "cnt_sammy", name: "Sammy Other", addresses: ["sammy@o.test"] },
        ]);
        const call = yield* apiClient(session);
        const emails = (q: string) =>
          Effect.map(call(`/v1/contacts/search?q=${q}`), (response) =>
            (response.body as readonly { readonly email: string }[]).map(
              (suggestion) => suggestion.email
            )
          );
        expect((yield* emails("sam@x.test"))[0]).toBe("sam@x.test");
        expect([...(yield* emails("sam"))].sort()).toEqual([
          "sam@x.test",
          "sam@x.test.0.example",
          "sammy@o.test",
        ]);
      }).pipe(Effect.scoped)
  );
});
