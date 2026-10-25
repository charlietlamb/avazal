import { createHmac } from "node:crypto";
import type { SearchQuery } from "@avazal/schema/search-query";
import {
  indexedForm,
  normalise,
  normaliseLookup,
} from "@avazal/schema/search-text";
import { OpenError, SealError } from "./errors";
import { type KeyMaterial, liveKey } from "./key-material";
import type { ScopeKeys } from "./scope-keys";
import { makeTermCache } from "./term-cache";

const termHashes = makeTermCache<number>();
const wordHashes = makeTermCache<readonly number[]>();

const MIN_PREFIX = 3;
const MAX_PREFIX = 12;
const LOOKUP_HASH_BYTES = 16;
const KEY_MARKER = "\u0000key";

const evicted = () => new SealError({ reason: "key material was evicted" });
const evictedForQuery = () =>
  new OpenError({ reason: "key material was evicted" });

const hmac32 = (searchKey: Buffer, term: string) =>
  createHmac("sha256", searchKey).update(term, "utf8").digest().readInt32BE(0);

const cacheKey = (material: KeyMaterial, term: string) =>
  `${material.id}\u0000${term}`;

const hashTerm = (
  material: KeyMaterial,
  term: string,
  onEvicted: () => Error
) => {
  const searchKey = liveKey(material, material.search, onEvicted);
  const key = cacheKey(material, term);
  return termHashes.get(key) ?? termHashes.set(key, hmac32(searchKey, term));
};

const prefixTerm = (prefix: string) => `p:${prefix}`;
const tagTerm = (tag: string) => `t:${tag}`;

const wordTerms = (word: string) => {
  const letters = Array.from(word);
  const terms = [indexedForm(word)];
  const longest = Math.min(letters.length, MAX_PREFIX);
  for (let length = MIN_PREFIX; length <= longest; length += 1) {
    terms.push(prefixTerm(letters.slice(0, length).join("")));
  }
  return terms;
};

const searchMarker = (
  material: KeyMaterial,
  onEvicted: () => Error = evicted
) => hashTerm(material, KEY_MARKER, onEvicted);

export const indexTerms = (
  keys: ScopeKeys,
  texts: readonly string[],
  tags: readonly string[] = []
): number[] => {
  const material = keys.current;
  liveKey(material, material.search, evicted);
  const hashes = new Set([searchMarker(material)]);
  for (const tag of tags) {
    hashes.add(hashTerm(material, tagTerm(tag), evicted));
  }
  for (const word of new Set(texts.flatMap(normalise))) {
    const key = cacheKey(material, word);
    const known =
      wordHashes.get(key) ??
      wordHashes.set(
        key,
        wordTerms(word).map((term) => hashTerm(material, term, evicted))
      );
    for (const hash of known) {
      hashes.add(hash);
    }
  }
  return [...hashes];
};

const queryTermsOf = (query: SearchQuery, tags: readonly string[]) => [
  ...query.words.map(indexedForm),
  ...query.prefixes
    .filter((prefix) => Array.from(prefix).length >= MIN_PREFIX)
    .map((prefix) =>
      prefixTerm(Array.from(prefix).slice(0, MAX_PREFIX).join(""))
    ),
  ...tags.map(tagTerm),
];

export const queryHashes = (
  material: KeyMaterial,
  query: SearchQuery,
  tags: readonly string[] = []
): number[] => {
  liveKey(material, material.search, evictedForQuery);
  return [
    ...new Set([
      searchMarker(material, evictedForQuery),
      ...queryTermsOf(query, tags).map((term) =>
        hashTerm(material, term, evictedForQuery)
      ),
    ]),
  ];
};

const lookupWith = (
  material: KeyMaterial,
  value: string,
  onEvicted: () => Error = evicted
) =>
  new Uint8Array(
    Buffer.concat([
      material.idBytes,
      createHmac("sha256", liveKey(material, material.lookup, onEvicted))
        .update(normaliseLookup(value), "utf8")
        .digest()
        .subarray(0, LOOKUP_HASH_BYTES),
    ])
  );

export const lookupHash = (keys: ScopeKeys, value: string): Uint8Array =>
  lookupWith(keys.current, value);

export const lookupCandidates = (
  keys: ScopeKeys,
  value: string
): Uint8Array[] =>
  keys.live.map((material) => lookupWith(material, value, evictedForQuery));
