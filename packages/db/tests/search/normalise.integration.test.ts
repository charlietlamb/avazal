import { expect } from "bun:test";
import { normalise } from "@avazal/contracts/search/text";
import { Database } from "@avazal/db/client";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";

const VOCABULARY = [
  "deploy",
  "Roadmap",
  "QUARTERLY",
  "budget",
  "ship",
  "it",
  "a",
  "I",
  "release",
  "notes",
  "Friday",
  "2026",
  "v2",
  "x86",
  "id42",
  "ok",
  "σήμερα",
  "Привет",
  "мир",
  "東京",
  "タワー",
  "한국어",
  "مرحبا",
  "שלום",
  "straße",
  "İstanbul",
  "ǅemal",
  "naïve",
  "café",
  "résumé",
  "Ångström",
];
const SEPARATORS = [
  " ",
  ", ",
  ". ",
  "! ",
  "? ",
  "\n",
  " (",
  ") ",
  ' "',
  '" ',
  " — ",
  "; ",
  ": ",
  " / ",
  " & ",
  "...",
  "\t",
  " * ",
  " # ",
  " @",
];

const corpus = (count: number) => {
  let seed = 7;
  const next = (limit: number) => {
    seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
    return seed % limit;
  };
  return Array.from({ length: count }, () =>
    Array.from(
      { length: 4 + next(20) },
      () =>
        `${VOCABULARY[next(VOCABULARY.length)]}${SEPARATORS[next(SEPARATORS.length)]}`
    ).join("")
  );
};

const foldAccents = (text: string) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .normalize("NFC");

const lexemes = (text: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.execute<{ word: string }>(
        sql`select unnest(tsvector_to_array(to_tsvector('simple', ${text}))) as word`
      )
    )
  ).pipe(Effect.map((result) => result.rows.map((row) => row.word).toSorted()));

const wordSet = (text: string) => [...new Set(normalise(text))].toSorted();

it.live(TestDatabase)("normalisation against Postgres simple", (it) => {
  it.effect(
    "matches to_tsvector('simple') word for word on a prose corpus",
    () =>
      Effect.gen(function* () {
        const texts = corpus(400);
        const mismatches: string[] = [];
        for (const text of texts) {
          const expected = yield* lexemes(foldAccents(text));
          const actual = wordSet(text);
          if (JSON.stringify(expected) !== JSON.stringify(actual)) {
            mismatches.push(
              `${text} => pg ${expected.join("|")} ours ${actual.join("|")}`
            );
          }
        }
        expect(mismatches).toEqual([]);
      })
  );

  it.effect(
    "documents where Postgres keeps compound tokens and we keep only parts",
    () =>
      Effect.gen(function* () {
        const cases = [
          "user@example.com",
          "https://acme.io/x",
          "café-au-lait",
          "3.14",
          "v2.0",
          "foo_bar",
        ];
        const rows: Record<string, { pg: string[]; ours: string[] }> = {};
        for (const text of cases) {
          rows[text] = { pg: yield* lexemes(text), ours: wordSet(text) };
        }
        expect(rows).toEqual({
          "user@example.com": {
            pg: ["user@example.com"],
            ours: ["com", "example", "user"],
          },
          "https://acme.io/x": {
            pg: ["/x", "acme.io", "acme.io/x"],
            ours: ["acme", "https", "io", "x"],
          },
          "café-au-lait": {
            pg: ["au", "café", "café-au-lait", "lait"],
            ours: ["au", "cafe", "lait"],
          },
          "3.14": { pg: ["3.14"], ours: ["14", "3"] },
          "v2.0": { pg: ["v2.0"], ours: ["0", "v2"] },
          foo_bar: { pg: ["bar", "foo"], ours: ["bar", "foo"] },
        });
      })
  );
});
