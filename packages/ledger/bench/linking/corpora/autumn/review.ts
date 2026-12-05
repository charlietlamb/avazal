import { existsSync, readFileSync } from "node:fs";
import { Option } from "effect";
import { decodeLine } from "./row";

const DEFAULT_EXPORT = `${import.meta.dir}/.private/messages.jsonl`;
const DEFAULT_DICTIONARY = "/usr/share/dict/words";
const SHOWN = 60;
const PLACEHOLDERS =
  /https:\/\/\S+|\b(?:person|channel|org|repo|ws|sha)-[0-9a-f]{8,12}\b|\[[a-z-]+\]/gu;
const CAPITALISED = /(?<![\p{L}\p{N}])\p{Lu}[\p{L}'’-]*\p{L}(?![\p{L}\p{N}])/gu;
const DIGITS = /\d(?:[ \t().+/:-]{0,2}\d){3,}/gu;
const QUOTED =
  /"[^"\n]{1,120}"|“[^”\n]{1,120}”|`[^`\n]{1,120}`|'[^'\n]{2,120}'(?!\p{L})/gu;

export const residualCandidates = (
  texts: readonly string[],
  dictionary: ReadonlySet<string>
) => {
  const tally = (pattern: RegExp, keep: (match: string) => boolean) => {
    const counts = new Map<string, number>();
    for (const text of texts) {
      for (const [match] of text.replace(PLACEHOLDERS, " ").matchAll(pattern)) {
        if (keep(match)) {
          counts.set(match, (counts.get(match) ?? 0) + 1);
        }
      }
    }
    return [...counts].toSorted((a, b) => b[1] - a[1]);
  };
  return {
    "capitalised words not in the dictionary": tally(
      CAPITALISED,
      (word) => !dictionary.has(word.toLowerCase())
    ),
    "digit runs (4 or more digits)": tally(DIGITS, () => true),
    "quoted strings": tally(QUOTED, () => true),
  };
};

if (import.meta.main) {
  const path = process.argv[2] ?? DEFAULT_EXPORT;
  const dictionaryPath = process.argv[3] ?? DEFAULT_DICTIONARY;
  const dictionary = new Set(
    existsSync(dictionaryPath)
      ? readFileSync(dictionaryPath, "utf8").toLowerCase().split("\n")
      : []
  );
  if (dictionary.size === 0) {
    console.log(
      `No dictionary at ${dictionaryPath}; every capitalised word is listed.`
    );
  }
  const texts = readFileSync(path, "utf8")
    .split("\n")
    .flatMap((line) => Option.toArray(decodeLine(line)))
    .map(({ text }) => text);
  for (const [category, entries] of Object.entries(
    residualCandidates(texts, dictionary)
  )) {
    console.log(`\n${category}: ${entries.length} distinct`);
    for (const [candidate, count] of entries.slice(0, SHOWN)) {
      console.log(`${String(count).padStart(6)}  ${candidate}`);
    }
  }
}
