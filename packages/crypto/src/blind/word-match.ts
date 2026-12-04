import { indexedForm, normalise } from "@avazal/schema/search/text";
import type { ScopeKeys } from "../scopes/scope-keys";
import { hashTerm } from "./blind-index";

const wordsOf = (texts: readonly string[]) => [
  ...new Set(texts.flatMap(normalise).map(indexedForm)),
];

export const wordHashSets = (keys: ScopeKeys, query: string): number[][] =>
  keys.live.map((material) =>
    wordsOf([query]).map((word) => hashTerm(material, word, "open"))
  );

export const containsWords = (texts: readonly string[], query: string) => {
  const found = new Set(wordsOf(texts));
  return wordsOf([query]).every((word) => found.has(word));
};
