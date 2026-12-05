import { createHmac } from "node:crypto";
import { createRedactor } from "../redact";

export interface Person {
  readonly id: string;
  readonly names: readonly (string | null)[];
}

export interface ScrubInput {
  readonly companies: readonly (string | null)[];
  readonly people: readonly Person[];
  readonly salt: string;
}

const KEPT_COMPANIES = /autumn|avazal/iu;
const MIN_NAME = 3;
const PHONE = /\+?\(?\d[\d\s().-]{7,}\d/gu;
const PHONE_SEPARATOR = /[\s().-]/gu;
const DIGIT = /\d/gu;
const SLACK_LINK = /https?:\/\/[\w.-]*slack\.com\/[^\s>)\]]*/giu;
const WORDS = /\s+/u;

const escapePattern = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");

const wordPattern = (value: string) =>
  new RegExp(
    `(?<![\\p{L}\\p{N}])${escapePattern(value)}(?![\\p{L}\\p{N}])`,
    "giu"
  );

const isPhone = (match: string) => {
  const digits = match.match(DIGIT)?.length ?? 0;
  const separators = match.match(PHONE_SEPARATOR)?.length ?? 0;
  return (
    digits >= 9 && digits <= 15 && (match.startsWith("+") || separators >= 2)
  );
};

const namesOf = ({ names }: Person) => [
  ...new Set(
    names
      .flatMap((name) => (name === null ? [] : [name, ...name.split(WORDS)]))
      .map((name) => name.trim())
      .filter((name) => name.length >= MIN_NAME)
  ),
];

const longestFirst = (
  rules: readonly (readonly [string, string])[]
): readonly (readonly [RegExp, string])[] =>
  rules
    .toSorted(([a], [b]) => b.length - a.length)
    .map(([from, to]) => [wordPattern(from), to]);

export const makeScrubber = ({ companies, people, salt }: ScrubInput) => {
  const pseudonymOf = (id: string) =>
    `person-${createHmac("sha256", salt).update(id).digest("hex").slice(0, 8)}`;
  const redactor = createRedactor();
  const count = { value: 0 };
  const hit = (to: string) => {
    count.value += 1;
    return to;
  };
  const rules = longestFirst([
    ...people.flatMap((person) =>
      namesOf(person).map((name) => [name, pseudonymOf(person.id)] as const)
    ),
    ...companies
      .flatMap((company) => (company === null ? [] : [company.trim()]))
      .filter(
        (company) => company.length >= MIN_NAME && !KEPT_COMPANIES.test(company)
      )
      .map((company) => [company, "[company]"] as const),
  ]);
  const scrub = (text: string) =>
    rules.reduce(
      (current, [pattern, to]) => current.replace(pattern, () => hit(to)),
      redactor
        .redact(text)
        .replace(SLACK_LINK, () => hit("[slack-link]"))
        .replace(PHONE, (match) => (isPhone(match) ? hit("[phone]") : match))
    );

  return {
    pseudonymOf,
    scrub,
    redactions: () => redactor.count() + count.value,
  };
};

export type Scrubber = ReturnType<typeof makeScrubber>;
