import { createHmac } from "node:crypto";
import type { SearchQuery } from "@avazal/schema/search-query";
import {
  indexedForm,
  indexedPrefix,
  indexedPrefixes,
  normalise,
  normaliseLookup,
} from "@avazal/schema/search-text";
import { type KeyMaterial, type KeyUse, liveKey } from "./key-material";
import type { ScopeKeys } from "./scope-keys";
import { makeTermCache } from "./term-cache";

const termHashes = makeTermCache<number>();
const wordHashes = makeTermCache<readonly number[]>();

const LOOKUP_HASH_BYTES = 16;
const KEY_MARKER = "\u0000key";

const hmac32 = (searchKey: Buffer, term: string) =>
  createHmac("sha256", searchKey).update(term, "utf8").digest().readInt32BE(0);

const cacheKey = (material: KeyMaterial, term: string) =>
  `${material.id}\u0000${term}`;

const hashTerm = (material: KeyMaterial, term: string, use: KeyUse) => {
  const searchKey = liveKey(material, material.search, use);
  const key = cacheKey(material, term);
  return termHashes.get(key) ?? termHashes.set(key, hmac32(searchKey, term));
};

const prefixTerm = (prefix: string) => `p:${prefix}`;
const tagTerm = (tag: string) => `t:${tag}`;

const wordTerms = (word: string) => [
  indexedForm(word),
  ...indexedPrefixes(word).map(prefixTerm),
];

const searchMarker = (material: KeyMaterial, use: KeyUse) =>
  hashTerm(material, KEY_MARKER, use);

export const indexTerms = (
  keys: ScopeKeys,
  texts: readonly string[],
  tags: readonly string[] = []
): number[] => {
  const material = keys.current;
  liveKey(material, material.search, "seal");
  const hashes = new Set([searchMarker(material, "seal")]);
  for (const tag of tags) {
    hashes.add(hashTerm(material, tagTerm(tag), "seal"));
  }
  for (const word of new Set(texts.flatMap(normalise))) {
    const key = cacheKey(material, word);
    const known =
      wordHashes.get(key) ??
      wordHashes.set(
        key,
        wordTerms(word).map((term) => hashTerm(material, term, "seal"))
      );
    for (const hash of known) {
      hashes.add(hash);
    }
  }
  return [...hashes];
};

const queryTermsOf = (query: SearchQuery, tags: readonly string[]) => [
  ...query.words.map(indexedForm),
  ...query.prefixes.flatMap((prefix) => {
    const indexed = indexedPrefix(prefix);
    return indexed === null ? [] : [prefixTerm(indexed)];
  }),
  ...tags.map(tagTerm),
];

export const queryHashes = (
  material: KeyMaterial,
  query: SearchQuery,
  tags: readonly string[] = []
): number[] => {
  liveKey(material, material.search, "open");
  const terms = queryTermsOf(query, tags);
  return terms.length === 0
    ? [searchMarker(material, "open")]
    : [...new Set(terms.map((term) => hashTerm(material, term, "open")))];
};

const lookupWith = (material: KeyMaterial, value: string, use: KeyUse) =>
  new Uint8Array(
    Buffer.concat([
      material.idBytes,
      createHmac("sha256", liveKey(material, material.lookup, use))
        .update(normaliseLookup(value), "utf8")
        .digest()
        .subarray(0, LOOKUP_HASH_BYTES),
    ])
  );

export const lookupHash = (keys: ScopeKeys, value: string): Uint8Array =>
  lookupWith(keys.current, value, "seal");

export const lookupCandidates = (
  keys: ScopeKeys,
  value: string
): Uint8Array[] =>
  keys.live.map((material) => lookupWith(material, value, "open"));
