const SEPARATOR = /[^\p{L}\p{N}]+/u;
const MARKS = /\p{M}/gu;
const INDEXED_LENGTH = 32;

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
