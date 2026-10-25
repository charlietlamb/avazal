import { createHmac } from "node:crypto";
import { OpenError, SealError } from "./errors";
import { type KeyMaterial, liveKey } from "./key-material";
import { indexedForm, normalise, normaliseLookup } from "./normalise";
import type { ScopeKeys } from "./scope-keys";
import type { SearchQuery } from "./search-query";

const MIN_PREFIX = 3;
const MAX_PREFIX = 12;
const LOOKUP_HASH_BYTES = 16;
const KEY_MARKER = "\u0000key";

const evicted = () => new SealError({ reason: "key material was evicted" });
const evictedForQuery = () =>
  new OpenError({ reason: "key material was evicted" });

const hashTerm = (searchKey: Buffer, term: string) =>
  createHmac("sha256", searchKey).update(term, "utf8").digest().readInt32BE(0);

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

export const searchMarker = (
  material: KeyMaterial,
  onEvicted: () => Error = evicted
) => hashTerm(liveKey(material, material.search, onEvicted), KEY_MARKER);

export const indexTerms = (
  keys: ScopeKeys,
  texts: readonly string[],
  tags: readonly string[] = []
): number[] => {
  const searchKey = liveKey(keys.current, keys.current.search, evicted);
  const terms = new Set<string>(tags.map(tagTerm));
  for (const word of new Set(texts.flatMap(normalise))) {
    for (const term of wordTerms(word)) {
      terms.add(term);
    }
  }
  const hashes = new Set([searchMarker(keys.current)]);
  for (const term of terms) {
    hashes.add(hashTerm(searchKey, term));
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
  const searchKey = liveKey(material, material.search, evictedForQuery);
  return [
    ...new Set([
      searchMarker(material, evictedForQuery),
      ...queryTermsOf(query, tags).map((term) => hashTerm(searchKey, term)),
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
