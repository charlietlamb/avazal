import { existsSync, readFileSync } from "node:fs";
import { Option } from "effect";
import { decodeLine } from "./row";
import { SECRET_WORD } from "./verify";

const DEFAULT_EXPORT = `${import.meta.dir}/.private/messages.jsonl`;
const DEFAULT_DICTIONARY = "/usr/share/dict/words";
const SHOWN = 60;
const BEFORE_CUE = 4;
const AFTER_CUE = 8;
const PLACEHOLDERS =
  /https:\/\/\S+|\b(?:person|channel|org|repo|ws|sha)-[0-9a-f]{8,12}\b|\[[a-z-]+\]/gu;
const CAPITALISED = /(?<![\p{L}\p{N}])\p{Lu}[\p{L}'’-]*\p{L}(?![\p{L}\p{N}])/gu;
const LOWERCASE = /(?<![\p{L}\p{N}])\p{Ll}[\p{Ll}'’-]*\p{Ll}(?![\p{L}\p{N}])/gu;
const MIXED =
  /(?<![\p{L}\p{N}])(?=[\p{L}\p{N}_-]*\p{L})(?=[\p{L}\p{N}_-]*\p{N})[\p{L}\p{N}_-]{3,}/gu;
const DIGITS = /\d(?:[ \t().+/:-]{0,2}\d){3,}/gu;
const QUOTED =
  /"[^"\n]{1,120}"|“[^”\n]{1,120}”|`[^`\n]{1,120}`|'[^'\n]{2,120}'(?!\p{L})/gu;
const CUE = new RegExp(SECRET_WORD.source, "giu");
const ASSIGNED_PLACE =
  /(?<![\p{L}\p{N}])(?:staging|stage|prod(?:uction)?|dev|test|qa|uat|sandbox|demo|admin|root|vpn|wi-?fi|db|database|server|host|account|user(?:name)?|guest|ssh|sftp|ftp|smtp|router|door|alarm|gate|locker|safe)\s*(?:\bis\b|\bwas\b|=|:)\s*\S+(?:\s+\S+){0,4}/giu;
const WORD = /\S+/gu;

const nearCues = (text: string) => {
  const words = [...text.matchAll(WORD)];
  return [...text.matchAll(CUE)].flatMap(({ index }) => {
    const at = words.findIndex((word) => word.index + word[0].length > index);
    return words
      .slice(Math.max(0, at - BEFORE_CUE), at + AFTER_CUE + 1)
      .map(([word]) => word);
  });
};

export const residualCandidates = (
  texts: readonly string[],
  dictionary: ReadonlySet<string>
) => {
  const tally = (
    find: (text: string) => Iterable<string>,
    keep: (match: string) => boolean
  ) => {
    const counts = new Map<string, number>();
    for (const text of texts) {
      for (const match of find(text.replace(PLACEHOLDERS, " "))) {
        if (keep(match)) {
          counts.set(match, (counts.get(match) ?? 0) + 1);
        }
      }
    }
    return [...counts].toSorted((a, b) => b[1] - a[1]);
  };
  const all = (pattern: RegExp) => (text: string) =>
    [...text.matchAll(pattern)].map(([match]) => match);
  const unknown = (word: string) => !dictionary.has(word.toLowerCase());
  return {
    "words within reach of a secret word, any case": tally(
      nearCues,
      () => true
    ),
    "environment or account words followed by is, = or :": tally(
      all(ASSIGNED_PLACE),
      () => true
    ),
    "words mixing letters and digits": tally(all(MIXED), () => true),
    "capitalised words not in the dictionary": tally(all(CAPITALISED), unknown),
    "lower-case words not in the dictionary": tally(all(LOWERCASE), unknown),
    "digit runs (4 or more digits)": tally(all(DIGITS), () => true),
    "quoted strings": tally(all(QUOTED), () => true),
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
      `No dictionary at ${dictionaryPath}; every capitalised and lower-case word is listed.`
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
