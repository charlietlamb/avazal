const SEPARATOR = /[^\p{L}\p{N}]+/u;
const MARKS = /\p{M}/gu;
const INDEXED_LENGTH = 32;
const PREFIX_LENGTHS = [3, 5];

export const normalise = (text: string): readonly string[] =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .normalize("NFD")
    .replace(MARKS, "")
    .normalize("NFC")
    .split(SEPARATOR)
    .filter((word) => word !== "");

export const indexedForm = (word: string) =>
  Array.from(word).slice(0, INDEXED_LENGTH).join("");

export const normaliseLookup = (value: string) =>
  value.normalize("NFKC").trim().toLowerCase();

export const isIndexedWord = (word: string) =>
  Array.from(word).length <= INDEXED_LENGTH;

export const indexedPrefixes = (word: string): readonly string[] => {
  const letters = Array.from(word);
  return PREFIX_LENGTHS.filter((length) => length <= letters.length).map(
    (length) => letters.slice(0, length).join("")
  );
};

export const indexedPrefix = (prefix: string): string | null =>
  indexedPrefixes(prefix).at(-1) ?? null;
