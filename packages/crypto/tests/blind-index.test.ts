import { describe, expect, test } from "bun:test";
import { matchesQuery, parseSearchQuery } from "@avazal/contracts/search/query";
import { normalise } from "@avazal/contracts/search/text";
import { Effect } from "effect";
import {
  indexTerms,
  lookupCandidates,
  lookupHash,
  queryHashes,
} from "../src/blind/blind-index";
import { Keyring } from "../src/keys/keyring";
import { CryptoMemoryLive } from "../src/layers";
import { chatScope } from "../src/scopes/scope";
import type { ScopeKeys } from "../src/scopes/scope-keys";

const withKeys = <A>(body: (keys: ScopeKeys, other: ScopeKeys) => A) =>
  Effect.runPromise(
    Effect.gen(function* () {
      const keyring = yield* Keyring;
      return body(
        yield* keyring.forScope(chatScope("chws_a")),
        yield* keyring.forScope(chatScope("chws_b"))
      );
    }).pipe(Effect.provide(CryptoMemoryLive))
  );

const indexed = (keys: ScopeKeys, text: string, query: string) => {
  const terms = new Set(indexTerms(keys, [text]));
  return queryHashes(keys.current, parseSearchQuery(query)).every((hash) =>
    terms.has(hash)
  );
};

describe("normalise", () => {
  test("folds case, width and diacritics and splits on non letters or digits", () => {
    expect(
      normalise(
        "Café-au-LAIT, naïve ＡＢＣ don't 3.14 user@example.com 東京タワー"
      )
    ).toEqual([
      "cafe",
      "au",
      "lait",
      "naive",
      "abc",
      "don",
      "t",
      "3",
      "14",
      "user",
      "example",
      "com",
      "東京タワー",
    ]);
  });
});

describe("index terms", () => {
  test("whole words and word starts of 3 and 5 letters are indexed; other prefixes use the longest indexed start", () =>
    withKeys((keys) => {
      const text = "Quarterly roadmap for internationalization";
      expect({
        word: indexed(keys, text, "roadmap"),
        shortPrefix: indexed(keys, text, "roa*"),
        fiveLetters: indexed(keys, text, "roadm*"),
        longPrefix: indexed(keys, text, "internationaliz*"),
        sharedStart: indexed(keys, "roast", "road*"),
        differentFive: indexed(keys, "roadside", "roadm*"),
        middle: indexed(keys, text, "map"),
        missing: indexed(keys, text, "budget"),
      }).toEqual({
        word: true,
        shortPrefix: true,
        fiveLetters: true,
        longPrefix: true,
        sharedStart: true,
        differentFive: false,
        middle: false,
        missing: false,
      });
    }));

  test("terms are de-duplicated, keyed per scope and carry a key marker", () =>
    withKeys((keys, other) => {
      const once = indexTerms(keys, ["deploy deploy DEPLOY"]);
      const theirs = indexTerms(other, ["deploy deploy DEPLOY"]);
      expect(once.length).toBe(new Set(once).size);
      expect(once.length).toBe(1 + 1 + 2);
      expect(once.some((hash) => theirs.includes(hash))).toBe(false);
      expect(indexTerms(keys, [""], ["has:link"]).length).toBe(2);
    }));

  test("tags are hashed apart from words", () =>
    withKeys((keys) => {
      const terms = new Set(indexTerms(keys, ["see the link"], ["has:link"]));
      const tag = queryHashes(keys.current, parseSearchQuery(""), ["has:link"]);
      const word = queryHashes(keys.current, parseSearchQuery("has link"));
      expect(tag.every((hash) => terms.has(hash))).toBe(true);
      expect(word.every((hash) => terms.has(hash))).toBe(false);
    }));

  test("lookups are exact, normalised and prefixed with the key id", () =>
    withKeys((keys) => {
      const hash = lookupHash(keys, " Maya@Example.com ");
      expect(hash.length).toBe(32);
      expect(
        Buffer.from(hash.subarray(0, 16)).equals(keys.current.idBytes)
      ).toBe(true);
      expect(
        Buffer.from(hash).equals(
          Buffer.from(lookupHash(keys, "maya@example.com"))
        )
      ).toBe(true);
      expect(
        Buffer.from(hash).equals(
          Buffer.from(lookupHash(keys, "maya@example.org"))
        )
      ).toBe(false);
      expect(lookupCandidates(keys, "maya@example.com").length).toBe(1);
    }));
});

describe("query parsing", () => {
  test("words, prefixes, phrases, exclusions and filters", () => {
    expect(
      parseSearchQuery(
        'Launch "release notes" deplo* -draft from:@maya in:#eng has:link is:thread before:2026-01-01 after:2025-06-01 re-org'
      )
    ).toEqual({
      words: ["launch", "release", "notes", "re", "org"],
      prefixes: ["deplo"],
      phrases: [
        { words: ["release", "notes"], prefixLast: false },
        { words: ["re", "org"], prefixLast: false },
      ],
      excluded: ["draft"],
      filters: {
        from: ["@maya"],
        in: ["#eng"],
        has: ["link"],
        is: ["thread"],
        before: "2026-01-01",
        after: "2025-06-01",
      },
    });
  });

  test("an unterminated quote is a phrase to the end", () => {
    expect(parseSearchQuery('"ship it').phrases).toEqual([
      { words: ["ship", "it"], prefixLast: false },
    ]);
  });

  test("matching checks words, prefixes, adjacency and exclusions on opened text", () => {
    const tokens = normalise("We ship the release notes on Friday");
    const matches = (query: string) =>
      matchesQuery(tokens, parseSearchQuery(query));
    expect({
      words: matches("release friday"),
      phrase: matches('"release notes"'),
      reversed: matches('"notes release"'),
      prefix: matches("fri*"),
      phrasePrefix: matches("release-no*"),
      excluded: matches("ship -friday"),
      collision: matches("tuesday"),
    }).toEqual({
      words: true,
      phrase: true,
      reversed: false,
      prefix: true,
      phrasePrefix: true,
      excluded: false,
      collision: false,
    });
  });
});
