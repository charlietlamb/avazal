import {
  matchesQuery,
  parseSearchQuery,
  type SearchQuery,
} from "@avazal/contracts/search/query";
import { indexedPrefix, normalise } from "@avazal/contracts/search/text";

const UNSPACED =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;

export const typeAheadQuery = (text: string): SearchQuery =>
  parseSearchQuery(`${text.trim()}*`);

export const matchesTitle = (query: SearchQuery, title: string) =>
  matchesQuery(normalise(title), query);

const bigrams = (word: string) => {
  const letters = Array.from(word);
  return letters.length < 2
    ? letters
    : letters.slice(1).map((letter, index) => `${letters[index]}${letter}`);
};

const termsOf = (text: string) =>
  normalise(text).flatMap((word) =>
    UNSPACED.test(word) ? bigrams(word) : [word]
  );

export const titleShare = (title: string, text: string) => {
  const wanted = [...new Set(termsOf(title))];
  if (wanted.length === 0) {
    return 0;
  }
  const words = normalise(text);
  const grams = new Set(termsOf(text));
  const found = wanted.filter(
    (term) =>
      grams.has(term) ||
      (!UNSPACED.test(term) &&
        matchesQuery(words, typeAheadQuery(indexedPrefix(term) ?? term)))
  );
  return found.length / wanted.length;
};
