import {
  COMMON_WORDS,
  CUSTOMER_CHANNEL_PREFIXES,
  KEPT_ORGS,
  LEGAL_SUFFIXES,
} from "./words";

export interface Person {
  readonly id: string;
  readonly kind: string;
  readonly names: readonly (string | null)[];
}

export interface Channel {
  readonly id: string;
  readonly name: string | null;
  readonly shared: boolean;
}

export interface Term {
  readonly anyCase: boolean;
  readonly text: string;
}

const WORD = "\\p{L}\\p{N}";
const BEFORE = `(?<![${WORD}])`;
const AFTER = `(?![${WORD}])`;
const MIN_WORD = 2;
const MIN_LOOSE = 3;
const ALWAYS_LOOSE = 5;
const SPACES = /\s+/u;
const EDGE_PUNCTUATION = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;
const NAME_SEPARATORS = /\s*(?:[|/,·•()[\]{}]|\s[-–—]\s)\s*/u;
const DOMAIN = /^[\w-]+(?:\.[\w-]+)+$/u;
const CHANNEL_PARTS = /[-_.]/u;
const CHANNEL_SEPARATORS = /[-_.]+/u;
const SEPARATOR_FORMS = [" ", "-", "_", "."];
const HAS_LETTER = /\p{L}/u;
const SPECIAL = /[.*+?^${}()|[\]\\]/gu;

const isLoose = (text: string) =>
  text.includes(" ") ||
  text.length >= ALWAYS_LOOSE ||
  (text.length >= MIN_LOOSE && !COMMON_WORDS.has(text.toLowerCase()));

const term = (text: string, forced = false): Term => ({
  text,
  anyCase: forced || isLoose(text),
});

const capitalized = (word: string) =>
  `${word.charAt(0).toUpperCase()}${word.slice(1)}`;

const escaped = (text: string) => text.replace(SPECIAL, "\\$&");

export const patternOf = ({ anyCase, text }: Term) =>
  new RegExp(
    `${BEFORE}${anyCase ? escaped(text) : `(?:${escaped(capitalized(text))}|${escaped(text.toUpperCase())})`}${AFTER}`,
    anyCase ? "giu" : "gu"
  );

const isKept = (word: string) => KEPT_ORGS.has(word.toLowerCase());

const wordsOf = (phrase: string) =>
  phrase
    .split(SPACES)
    .map((word) => word.replace(EDGE_PUNCTUATION, ""))
    .filter((word) => word.length >= MIN_WORD && HAS_LETTER.test(word));

export const personTerms = ({ names }: Person): Term[] =>
  names.flatMap((name) =>
    name === null
      ? []
      : name.split(NAME_SEPARATORS).flatMap((part) => {
          const words = wordsOf(part).filter((word) => !isKept(word));
          return [
            ...(words.length > 1 ? [term(words.join(" "))] : []),
            ...words.map((word) => term(word)),
          ];
        })
  );

export const companyTerms = (company: string): Term[] => {
  const trimmed = company.trim();
  if (DOMAIN.test(trimmed)) {
    const label = trimmed.split(".")[0] ?? "";
    return isKept(label) ? [] : [term(trimmed, true), term(label, true)];
  }
  const words = wordsOf(trimmed);
  if (words.length === 0 || words.some(isKept)) {
    return [];
  }
  const core = words.filter((word) => !LEGAL_SUFFIXES.has(word.toLowerCase()));
  return [
    term(words.join(" "), true),
    ...(core.length > 0 ? [term(core.join(" "), true)] : []),
    ...core.map((word) => term(word)).filter(({ anyCase }) => anyCase),
  ];
};

export const customerTerms = ({ name, shared }: Channel): Term[] => {
  if (name === null) {
    return [];
  }
  const parts = name.split(CHANNEL_PARTS);
  const customer =
    shared ||
    parts.some((part) => CUSTOMER_CHANNEL_PREFIXES.has(part.toLowerCase()));
  return customer
    ? parts
        .filter(
          (part) =>
            !(CUSTOMER_CHANNEL_PREFIXES.has(part.toLowerCase()) || isKept(part))
        )
        .map((part) => term(part))
        .filter(({ anyCase }) => anyCase)
    : [];
};

export const channelTerms = ({ name }: Channel): Term[] => {
  if (name === null || isKept(name)) {
    return [];
  }
  const parts = name.split(CHANNEL_SEPARATORS).filter((part) => part !== "");
  const forms = new Set([
    name,
    ...SEPARATOR_FORMS.map((joint) => parts.join(joint)),
  ]);
  return [
    term(`#${name}`, true),
    ...[...forms].filter((form) => form !== "").map((form) => term(form, true)),
  ];
};
