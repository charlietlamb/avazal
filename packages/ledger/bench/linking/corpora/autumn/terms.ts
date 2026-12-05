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
  readonly open?: boolean;
  readonly parts?: readonly string[];
  readonly plural?: boolean;
  readonly text: string;
}

const WORD = "\\p{L}\\p{N}";
const BEFORE = `(?<![${WORD}])`;
const AFTER = `(?![${WORD}])`;
const PLURAL = "(?:['’]?s|es)?";
const MIN_WORD = 2;
const MIN_LOOSE = 3;
const MIN_OPEN = 4;
const ALWAYS_LOOSE = 5;
const SPACES = /\s+/u;
const EDGE_PUNCTUATION = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;
const NAME_SEPARATORS = /\s*(?:[|/,·•()[\]{}]|\s[-–—]\s)\s*/u;
const DOMAIN = /^[\w-]+(?:\.[\w-]+)+$/u;
const CHANNEL_PARTS = /[-_.]/u;
const NON_WORD = /[^\p{L}\p{N}]+/u;
const MARKS = /\p{M}/gu;
const SEPARATOR_RUN = "[^\\p{L}\\p{N}\\n]{0,3}";
const HAS_LETTER = /\p{L}/u;
const SPECIAL = /[.*+?^${}()|[\]\\]/gu;

const folded = (text: string) =>
  text.normalize("NFKD").replace(MARKS, "").normalize("NFKC");

const spellings = (raw: string) => [
  ...new Set([raw.normalize("NFKC"), folded(raw)]),
];

const partsOf = (text: string) =>
  text.split(NON_WORD).filter((part) => part !== "");

const wholeTerm = (text: string, extra: Partial<Term> = {}): Term[] => {
  const parts = partsOf(text);
  return parts.join("").length < MIN_WORD
    ? []
    : [{ text, anyCase: true, parts, ...extra }];
};

const isLoose = (text: string) =>
  text.includes(" ") ||
  text.length >= ALWAYS_LOOSE ||
  (text.length >= MIN_LOOSE && !COMMON_WORDS.has(text.toLowerCase()));

const term = (text: string, extra: Partial<Term> = {}): Term => ({
  text,
  anyCase: isLoose(text),
  ...extra,
});

const capitalized = (word: string) =>
  `${word.charAt(0).toUpperCase()}${word.slice(1)}`;

const escaped = (text: string) => text.replace(SPECIAL, "\\$&");

const bodyOf = ({ anyCase, parts, text }: Term) => {
  if (parts !== undefined) {
    return parts.map(escaped).join(SEPARATOR_RUN);
  }
  return anyCase
    ? escaped(text)
    : `(?:${escaped(capitalized(text))}|${escaped(text.toUpperCase())})`;
};

export const termKey = ({ anyCase, open, plural, text }: Term) =>
  `${anyCase ? "i" : "c"}${open ? "o" : "b"}${plural ? "p" : "s"}:${text}`;

export const patternOf = (term: Term) =>
  new RegExp(
    `${BEFORE}${bodyOf(term)}${term.plural ? PLURAL : ""}${term.open ? "" : AFTER}`,
    term.anyCase ? "giu" : "gu"
  );

const isKept = (word: string) => KEPT_ORGS.has(word.toLowerCase());

const wordsOf = (phrase: string) =>
  phrase
    .split(SPACES)
    .map((word) => word.replace(EDGE_PUNCTUATION, ""))
    .filter((word) => word.length >= MIN_WORD && HAS_LETTER.test(word));

const handleTerms = (words: readonly string[]): Term[] => {
  const [first = "", ...rest] = words;
  const last = rest.at(-1);
  return last === undefined
    ? []
    : [
        { text: `${first}${last.charAt(0)}`, anyCase: true, plural: true },
        { text: `${first.charAt(0)}${last}`, anyCase: true, plural: true },
        ...wholeTerm(words.toReversed().join(" "), { plural: true }),
      ];
};

export const personTerms = ({ names }: Person): Term[] =>
  names.flatMap((raw) =>
    raw === null
      ? []
      : spellings(raw).flatMap((name) => [
          ...(partsOf(name).length > 1
            ? wholeTerm(name, { plural: true })
            : []),
          ...name.split(NAME_SEPARATORS).flatMap((part) => {
            const words = wordsOf(part).filter((word) => !isKept(word));
            return [
              ...(words.length > 1
                ? [
                    term(words.join(" "), { plural: true }),
                    ...handleTerms(words),
                  ]
                : []),
              ...words.map((word) => term(word, { plural: true })),
            ];
          }),
        ])
  );

const strippedForms = (words: readonly string[]) => {
  const forms: string[] = [];
  let rest = words;
  while (
    rest.length > 1 &&
    LEGAL_SUFFIXES.has((rest.at(-1) ?? "").toLowerCase())
  ) {
    rest = rest.slice(0, -1);
    forms.push(rest.join(" "));
  }
  return forms;
};

const openWhenLong = (text: string) => ({
  open: partsOf(text).join("").length >= MIN_OPEN,
});

const companySpelling = (trimmed: string): Term[] => {
  if (DOMAIN.test(trimmed)) {
    const label = trimmed.split(".")[0] ?? "";
    return [
      ...wholeTerm(trimmed),
      ...(isKept(label) ? [] : wholeTerm(label, openWhenLong(label))),
    ];
  }
  const words = wordsOf(trimmed);
  const core = words.filter((word) => !LEGAL_SUFFIXES.has(word.toLowerCase()));
  return [
    ...wholeTerm(trimmed),
    ...strippedForms(words)
      .filter((form) => !isKept(form))
      .flatMap((form) => wholeTerm(form, openWhenLong(form))),
    ...core
      .filter((word) => !isKept(word))
      .map((word) => term(word, openWhenLong(word)))
      .filter(({ anyCase }) => anyCase),
  ];
};

export const companyTerms = (company: string): Term[] =>
  spellings(company.trim()).flatMap(companySpelling);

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

export const channelTerms = ({ name }: Channel): Term[] =>
  name === null
    ? []
    : spellings(name).flatMap((normal) => {
        const parts = partsOf(normal);
        return parts.length === 0
          ? []
          : [
              { text: `#${normal}`, anyCase: true, parts: ["#", ...parts] },
              ...wholeTerm(normal),
            ];
      });
