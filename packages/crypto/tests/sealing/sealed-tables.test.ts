import { describe, expect, test } from "bun:test";
import { bytea } from "@avazal/db/schema/crypto/columns";
import { parseSearchQuery } from "@avazal/schema/search/query";
import { integer, pgTable, text } from "drizzle-orm/pg-core";
import { PgDialect } from "drizzle-orm/pg-core/dialect";
import { Cause, Effect, Exit, Schema } from "effect";
import { KeyDestroyed } from "../../src/errors";
import { Keyring } from "../../src/keys/keyring";
import { CryptoMemoryLive } from "../../src/layers";
import { orgScope } from "../../src/scopes/scope";
import { Cipher } from "../../src/sealing/cipher";
import { openRow } from "../../src/sealing/sealed-row";
import { sealedTable } from "../../src/sealing/sealed-table";
import { SealedTables } from "../../src/sealing/sealed-tables";

const notes = pgTable("notes", {
  orgId: text("org_id").notNull(),
  id: text("id").notNull(),
  title: bytea("title").notNull(),
  email: bytea("email"),
  tags: bytea("tags").notNull(),
  searchTerms: integer("search_terms").array().notNull(),
  emailLookup: bytea("email_lookup"),
});

const Notes = sealedTable(notes, {
  scope: ["orgId", orgScope],
  rowId: ["orgId", "id"],
  cells: {
    title: Schema.String,
    email: Schema.NullOr(Schema.String),
    tags: Schema.Array(Schema.String),
  },
  search: { from: ["title"], text: (cells) => [cells.title] },
  lookups: { emailLookup: { from: "email", value: (cells) => cells.email } },
});

const suppressions = pgTable("suppressions", {
  orgId: text("org_id").notNull(),
  address: bytea("address").notNull(),
  addressLookup: bytea("address_lookup").notNull(),
});

const Suppressions = sealedTable(suppressions, {
  scope: ["orgId", orgScope],
  rowId: ["orgId", "addressLookup"],
  cells: { address: Schema.String },
  lookups: {
    addressLookup: { from: "address", value: (cells) => cells.address },
  },
});

const Live = CryptoMemoryLive;

const run = <A>(
  effect: Effect.Effect<A, never, SealedTables | Keyring | Cipher>
) => Effect.runPromise(Effect.provide(effect, Live));

const plain = {
  orgId: "org_a",
  id: "n1",
  title: "Quarterly roadmap canary",
  email: "Maya@Example.com",
  tags: ["x"],
};

describe("sealed tables", () => {
  test("seal fills search terms and lookups and open restores the plaintext", async () => {
    const result = await run(
      Effect.gen(function* () {
        const sealed = yield* SealedTables;
        const [stored] = yield* sealed.seal(Notes, [plain]);
        const reopened = yield* sealed.open(
          Notes,
          stored === undefined ? [] : [stored]
        );
        return { stored, reopened };
      })
    );
    const bytes = Buffer.from(JSON.stringify(result.stored));
    expect(bytes.includes("canary")).toBe(false);
    expect(result.stored?.searchTerms?.length).toBeGreaterThan(3);
    expect(result.stored?.emailLookup).toBeInstanceOf(Uint8Array);
    expect(result.reopened).toEqual([
      {
        ...plain,
        searchTerms: result.stored?.searchTerms,
        emailLookup: result.stored?.emailLookup,
      },
    ]);
  });

  test("partial writes seal only what is given; null stays null", async () => {
    const result = await run(
      Effect.gen(function* () {
        const sealed = yield* SealedTables;
        return yield* sealed.seal(Notes, [
          { orgId: "org_a", id: "n2", email: null },
        ]);
      })
    );
    expect(result).toEqual([
      { orgId: "org_a", id: "n2", email: null, emailLookup: null },
    ]);
  });

  test("rows of a destroyed scope are left out of reads", async () => {
    const opened = await run(
      Effect.gen(function* () {
        const sealed = yield* SealedTables;
        const stored = yield* sealed.seal(Notes, [
          plain,
          { ...plain, orgId: "org_b" },
        ]);
        yield* (yield* Keyring).destroy(orgScope("org_a"));
        return yield* sealed.open(Notes, stored);
      })
    );
    expect(opened.map((row) => row.orgId)).toEqual(["org_b"]);
  });

  test("sealing into a destroyed scope dies with the destroyed key id", async () => {
    const result = await Effect.runPromise(
      Effect.gen(function* () {
        const sealed = yield* SealedTables;
        const keys = yield* (yield* Keyring).forScope(orgScope("org_a"));
        yield* (yield* Keyring).destroy(orgScope("org_a"));
        const exit = yield* Effect.exit(sealed.seal(Notes, [plain]));
        const defect = Exit.isFailure(exit)
          ? Cause.squash(exit.cause)
          : undefined;
        return { keyId: keys.current.id, defect };
      }).pipe(Effect.provide(Live))
    );
    expect(result.defect).toBeInstanceOf(KeyDestroyed);
    expect(result.defect).toMatchObject({ keyId: result.keyId });
  });

  test("a row moved to another id fails to open", async () => {
    const exit = await Effect.runPromiseExit(
      Effect.gen(function* () {
        const sealed = yield* SealedTables;
        const [stored] = yield* sealed.seal(Notes, [plain]);
        return yield* sealed.open(
          Notes,
          stored === undefined ? [] : [{ ...stored, id: "n9" }]
        );
      }).pipe(Effect.provide(Live))
    );
    expect(exit._tag).toBe("Failure");
  });

  test("a row id may name a lookup column the seal derives", async () => {
    const result = await run(
      Effect.gen(function* () {
        const sealed = yield* SealedTables;
        const [stored] = yield* sealed.seal(Suppressions, [
          { orgId: "org_a", address: "Maya@Example.com" },
        ]);
        const [other] = yield* sealed.seal(Suppressions, [
          { orgId: "org_a", address: "kai@example.com" },
        ]);
        if (stored === undefined || other === undefined) {
          return { opened: [], moved: "missing" };
        }
        const opened = yield* sealed.open(Suppressions, [stored]);
        const moved = yield* sealed
          .open(Suppressions, [
            { ...stored, addressLookup: other.addressLookup },
          ])
          .pipe(
            Effect.as("opened"),
            Effect.catchAllDefect(() => Effect.succeed("refused"))
          );
        return { opened: opened.map((row) => row.address), moved };
      })
    );
    expect(result).toEqual({ opened: ["Maya@Example.com"], moved: "refused" });
  });

  test("text cells hold UTF-8 and other cells hold JSON, as blobs do", async () => {
    const result = await run(
      Effect.gen(function* () {
        const sealed = yield* SealedTables;
        const cipher = yield* Cipher;
        const [stored] = yield* sealed.seal(Notes, [plain]);
        if (stored === undefined) {
          return [];
        }
        const title = yield* cipher.open(
          Notes.aad("title", stored),
          stored.title
        );
        const tags = yield* cipher.open(Notes.aad("tags", stored), stored.tags);
        return [title, tags].map((bytes) => new TextDecoder().decode(bytes));
      }).pipe(Effect.orDie)
    );
    expect(result).toEqual(["Quarterly roadmap canary", '["x"]']);
  });

  test("a batch open returns what opening each row alone returns, in order", async () => {
    const result = await run(
      Effect.gen(function* () {
        const sealed = yield* SealedTables;
        const keyring = yield* Keyring;
        const rows = Array.from({ length: 30 }, (_, index) => ({
          ...plain,
          orgId: index % 3 === 0 ? "org_b" : "org_a",
          id: `n${index}`,
          email: index % 4 === 0 ? null : `user${index}@example.com`,
          tags: [`t${index}`],
        }));
        const stored = yield* sealed.seal(Notes, rows);
        const batch = yield* sealed.open(Notes, stored);
        const single = yield* Effect.forEach(stored, (row) =>
          Effect.map(keyring.forScope(Notes.scopeOf(row)), (keys) =>
            openRow(Notes, keys, row)
          )
        );
        return { batch, single, ids: batch.map((row) => row.id) };
      }).pipe(Effect.orDie)
    );
    expect(result.single).toEqual(result.batch);
    expect(result.ids).toEqual(Array.from({ length: 30 }, (_, i) => `n${i}`));
  });

  test("one tampered row fails the whole batch", async () => {
    const exit = await Effect.runPromiseExit(
      Effect.gen(function* () {
        const sealed = yield* SealedTables;
        const [first, second] = yield* sealed.seal(Notes, [
          plain,
          { ...plain, id: "n2" },
        ]);
        if (first === undefined || second === undefined) {
          return [];
        }
        const tampered = Uint8Array.from(second.title);
        tampered.set([255 - (tampered.at(-1) ?? 0)], tampered.length - 1);
        return yield* sealed.open(Notes, [
          first,
          { ...second, title: tampered },
        ]);
      }).pipe(Effect.provide(Live))
    );
    expect(Exit.isFailure(exit) && Cause.isDie(exit.cause)).toBe(true);
  });

  test("match and lookup build SQL against the declared columns", async () => {
    const dialect = new PgDialect();
    const result = await run(
      Effect.gen(function* () {
        const sealed = yield* SealedTables;
        yield* sealed.seal(Notes, [plain]);
        return {
          match: dialect.sqlToQuery(
            yield* sealed.match(Notes, "org_a", parseSearchQuery("roadmap"))
          ).sql,
          lookup: dialect.sqlToQuery(
            yield* sealed.lookup(
              Notes,
              "emailLookup",
              "org_a",
              "maya@example.com"
            )
          ).sql,
          matches: Notes.matches(
            { ...plain },
            parseSearchQuery('"quarterly roadmap"')
          ),
        };
      })
    );
    expect(result).toEqual({
      match: '"notes"."search_terms" @> ARRAY[$1]::int4[]',
      lookup: '"notes"."email_lookup" in ($1)',
      matches: true,
    });
  });
});
