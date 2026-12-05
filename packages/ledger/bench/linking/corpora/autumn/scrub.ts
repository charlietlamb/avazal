import { createHmac } from "node:crypto";
import { createRedactor } from "../redact";
import {
  BROADCASTS,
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

export interface ScrubInput {
  readonly channels: readonly Channel[];
  readonly companies: readonly (string | null)[];
  readonly people: readonly Person[];
  readonly salt: string;
}

interface Step {
  readonly apply: (text: string, hit: (to: string) => string) => string;
  readonly category: string;
}

const WORD = "\\p{L}\\p{N}";
const BEFORE = `(?<![${WORD}])`;
const AFTER = `(?![${WORD}])`;
const MID_SENTENCE = `(?:(?<=[${WORD},;)]\\s+)|(?<=@))`;
const MIN_WORD = 2;
const MIN_LOOSE = 3;
const HASH_SHOWN = 8;

const PROTECTED =
  /https?:\/\/[^\s<>()[\]"'|]+|\[(?:url|email|phone|redacted|slack-link|slack-id|company|person|channel|group|stripe-id)\]|(?:person|channel)-[0-9a-f]{8}|(?<![A-Za-z\d])[A-Z][A-Z\d]{1,9}-\d+|#\d+/gu;
const URL = /https?:\/\/[^\s<>()[\]"'|]+/giu;
const TRAILING = /[.,;:!?]+$/u;
const GITHUB =
  /^https:\/\/(?:www\.)?github\.com\/[\w.-]+\/[\w.-]+\/(?:pull|issues|commit|compare|discussions)\/[\w.]+/iu;
const LINEAR = /^https:\/\/linear\.app\/[\w-]+\/issue\/[A-Z][A-Z\d]*-\d+/u;
const SLACK_HOST =
  /^https?:\/\/(?:[\w-]+\.)*slack(?:-files)?\.com(?:[/:?#]|$)/iu;
const SLACK_LINK_LABEL = /<(https?:[^|>\s]+)\|[^>]*>/gu;
const SLACK_USER = /<@([UW][A-Z0-9]+)(?:\|[^>]*)?>/gu;
const SLACK_CHANNEL = /<#([CG][A-Z0-9]+)(?:\|[^>]*)?>/gu;
const SLACK_GROUP = /<!subteam\^[A-Z0-9]+(?:\|[^>]*)?>/gu;
const BARE_USER = /(?<![\w/])[UW](?=[A-Z0-9]*\d)[A-Z0-9]{8,11}(?!\w)/gu;
const BARE_PLACE = /(?<![\w/])[CGT](?=[A-Z0-9]*\d)[A-Z0-9]{8,11}(?!\w)/gu;
const STRIPE_KEY = /\b[spr]k_(?:live|test)_[A-Za-z0-9]{8,}/gu;
const JWT = /\beyJ[\w-]{5,}\.[\w-]{5,}\.[\w-]{5,}/gu;
const ASSIGNED_SECRET =
  /\b(password|passwd|pwd|secret|token|api[_-]?key|apikey|access[_-]?key|client[_-]?secret)(\s*[:=]\s*|\s+is\s+)(?!\[redacted\])(\S+)/giu;
const KEY_LIKE = /[A-Za-z0-9_-]{20,}/gu;
const STRIPE_ID =
  /\b(?:cus|sub|pi|ch|in|acct|price|prod|evt|pm|seti|si|py|re|txn|ii|il|cs|po|tr)_(?=[A-Za-z]*\d)[A-Za-z0-9]{8,}\b/gu;
const PHONE = /\+?\(?\d[\d\s().-]{7,}\d/gu;
const PHONE_SEPARATOR = /[\s().-]/gu;
const DIGIT = /\d/gu;
const HANDLE = /@(?!person-|channel-)(\p{L}[\p{L}\p{N}._-]{1,30})/gu;
const GREETED =
  /(?<=\b(?:[Hh]i|[Hh]ey|[Hh]ello|[Tt]hanks|[Tt]hx|[Tt]y|cc|CC|[Pp]ing)\s+)(\p{Lu}\p{Ll}+)(?![\p{L}\p{N}])/gu;
const LOWER = /[a-z]/u;
const UPPER = /[A-Z]/u;
const HAS_DIGIT = /\d/u;
const HAS_LETTER = /\p{L}/u;
const SPACES = /\s+/u;
const EDGE_PUNCTUATION = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;
const NAME_SEPARATORS = /\s*(?:[|/,·•()[\]{}]|\s[-–—]\s)\s*/u;
const DOMAIN = /^[\w-]+(?:\.[\w-]+)+$/u;
const CHANNEL_PARTS = /[-_.]/u;

const escapePattern = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");

const isKeyLike = (token: string) =>
  LOWER.test(token) && UPPER.test(token) && HAS_DIGIT.test(token);

const isPhone = (match: string) => {
  const digits = match.match(DIGIT)?.length ?? 0;
  const separators = match.match(PHONE_SEPARATOR)?.length ?? 0;
  return (
    digits >= 9 && digits <= 15 && (match.startsWith("+") || separators >= 2)
  );
};

const isKept = (word: string) => KEPT_ORGS.has(word.toLowerCase());

const wordsOf = (phrase: string) =>
  phrase
    .split(SPACES)
    .map((word) => word.replace(EDGE_PUNCTUATION, ""))
    .filter((word) => word.length >= MIN_WORD && HAS_LETTER.test(word));

const capitalized = (word: string) =>
  `${word.charAt(0).toUpperCase()}${word.slice(1)}`;

const patternOf = (term: string) => {
  const loose =
    term.includes(" ") ||
    (term.length >= MIN_LOOSE && !COMMON_WORDS.has(term.toLowerCase()));
  return loose
    ? new RegExp(`${BEFORE}${escapePattern(term)}${AFTER}`, "giu")
    : new RegExp(
        `${MID_SENTENCE}${escapePattern(capitalized(term))}${AFTER}`,
        "gu"
      );
};

const termsOf = (phrase: string) => {
  const words = wordsOf(phrase).filter((word) => !isKept(word));
  return words.length > 1 ? [words.join(" "), ...words] : words;
};

const personTerms = ({ names }: Person) =>
  names.flatMap((name) =>
    name === null
      ? []
      : name
          .split(NAME_SEPARATORS)
          .filter((part) => !wordsOf(part).some(isKept))
          .flatMap(termsOf)
  );

const companyTerms = (company: string) => {
  const trimmed = company.trim();
  if (DOMAIN.test(trimmed)) {
    const label = trimmed.split(".")[0] ?? "";
    return isKept(label) ? [] : [trimmed, ...termsOf(label)];
  }
  const words = wordsOf(trimmed);
  if (words.some(isKept)) {
    return [];
  }
  const core = words.filter((word) => !LEGAL_SUFFIXES.has(word.toLowerCase()));
  return [
    ...(words.length > 1 ? [words.join(" ")] : []),
    ...termsOf(core.join(" ")),
  ];
};

const customerTerms = ({ name, shared }: Channel) => {
  if (name === null) {
    return [];
  }
  const parts = name.split(CHANNEL_PARTS);
  const customer =
    shared ||
    parts.some((part) => CUSTOMER_CHANNEL_PREFIXES.has(part.toLowerCase()));
  return customer
    ? parts.filter(
        (part) =>
          part.length >= MIN_WORD &&
          !CUSTOMER_CHANNEL_PREFIXES.has(part.toLowerCase()) &&
          !isKept(part)
      )
    : [];
};

const outsideProtected = (text: string, change: (free: string) => string) => {
  let out = "";
  let at = 0;
  for (const match of text.matchAll(PROTECTED)) {
    out += change(text.slice(at, match.index)) + match[0];
    at = match.index + match[0].length;
  }
  return out + change(text.slice(at));
};

const keptUrl = (url: string) => {
  const kept = GITHUB.exec(url)?.[0] ?? LINEAR.exec(url)?.[0];
  if (kept !== undefined) {
    return kept;
  }
  return SLACK_HOST.test(url) ? "[slack-link]" : "[url]";
};

const rulesStep = (
  category: string,
  rules: readonly (readonly [string, string])[]
): Step => {
  const compiled = [...new Map(rules.map(([term, to]) => [term, to]))]
    .toSorted(([a], [b]) => b.length - a.length)
    .map(([term, to]) => [patternOf(term), to] as const);
  return {
    category,
    apply: (text, hit) =>
      outsideProtected(text, (free) =>
        compiled.reduce(
          (current, [pattern, to]) => current.replace(pattern, () => hit(to)),
          free
        )
      ),
  };
};

export const makeScrubber = ({
  channels,
  companies,
  people,
  salt,
}: ScrubInput) => {
  if (salt.trim() === "") {
    throw new Error("pseudonym salt is empty");
  }
  const hash = (value: string) =>
    createHmac("sha256", salt).update(value).digest("hex").slice(0, HASH_SHOWN);
  const pseudonymOf = (id: string) => `person-${hash(id)}`;
  const channelOf = (id: string) => `channel-${hash(`channel:${id}`)}`;
  const selected = new Map(channels.map((channel) => [channel.id, channel]));
  const redactor = createRedactor();

  const steps: readonly Step[] = [
    {
      category: "slack-markup",
      apply: (text, hit) =>
        text
          .replace(SLACK_LINK_LABEL, (_, url: string) => url)
          .replace(SLACK_USER, (_, id: string) => hit(`@${pseudonymOf(id)}`))
          .replace(SLACK_CHANNEL, (_, id: string) =>
            hit(selected.has(id) ? `#${channelOf(id)}` : "#[channel]")
          )
          .replace(SLACK_GROUP, () => hit("@[group]")),
    },
    {
      category: "url",
      apply: (text, hit) =>
        text.replace(URL, (match) => {
          const url = match.replace(TRAILING, "");
          const kept = keptUrl(url);
          return (kept === url ? url : hit(kept)) + match.slice(url.length);
        }),
    },
    {
      category: "secret",
      apply: (text, hit) =>
        text
          .replace(STRIPE_KEY, () => hit("[redacted]"))
          .replace(JWT, () => hit("[redacted]"))
          .replace(
            ASSIGNED_SECRET,
            (_, label: string, separator: string) =>
              `${label}${separator}${hit("[redacted]")}`
          )
          .replace(STRIPE_ID, () => hit("[stripe-id]"))
          .replace(KEY_LIKE, (token) =>
            isKeyLike(token) ? hit("[redacted]") : token
          ),
    },
    {
      category: "email-or-token",
      apply: (text) => redactor.redact(text),
    },
    {
      category: "phone",
      apply: (text, hit) =>
        text.replace(PHONE, (match) =>
          isPhone(match) ? hit("[phone]") : match
        ),
    },
    {
      category: "slack-id",
      apply: (text, hit) =>
        outsideProtected(text, (free) =>
          free
            .replace(BARE_USER, (id) => hit(pseudonymOf(id)))
            .replace(BARE_PLACE, (id) =>
              hit(selected.has(id) ? channelOf(id) : "[slack-id]")
            )
        ),
    },
    rulesStep("channel-name", [
      ...channels.flatMap(({ id, name }) =>
        name === null ? [] : [[`#${name}`, `#${channelOf(id)}`] as const]
      ),
      ...channels.flatMap((channel) =>
        customerTerms(channel).length > 0 && channel.name !== null
          ? [[channel.name, channelOf(channel.id)] as const]
          : []
      ),
    ]),
    rulesStep("name", [
      ...people
        .filter(({ kind }) => kind === "person")
        .flatMap((person) =>
          personTerms(person).map(
            (term) => [term, pseudonymOf(person.id)] as const
          )
        ),
    ]),
    rulesStep("company", [
      ...companies.flatMap((company) =>
        company === null
          ? []
          : companyTerms(company).map((term) => [term, "[company]"] as const)
      ),
      ...channels.flatMap((channel) =>
        customerTerms(channel).map((term) => [term, "[company]"] as const)
      ),
    ]),
    {
      category: "unresolved-person",
      apply: (text, hit) =>
        outsideProtected(text, (free) =>
          free
            .replace(HANDLE, (match, handle: string) =>
              BROADCASTS.has(handle.toLowerCase()) ? match : hit("@[person]")
            )
            .replace(GREETED, (name: string) =>
              COMMON_WORDS.has(name.toLowerCase()) ? name : hit("[person]")
            )
        ),
    },
  ];

  const counts: Record<string, number> = {};
  const counter = (category: string) => (to: string) => {
    counts[category] = (counts[category] ?? 0) + 1;
    return to;
  };

  const scrub = (text: string) =>
    steps.reduce((current, step) => {
      const before = redactor.count();
      const next = step.apply(current, counter(step.category));
      const redacted = redactor.count() - before;
      if (redacted > 0) {
        counts[step.category] = (counts[step.category] ?? 0) + redacted;
      }
      return next;
    }, text);

  const leaksIn = (text: string) => {
    const probe = createRedactor();
    return steps.flatMap(({ category, apply }) =>
      (category === "email-or-token"
        ? probe.redact(text)
        : apply(text, (to) => to)) === text
        ? []
        : [category]
    );
  };

  return {
    channelOf,
    leaksIn,
    pseudonymOf,
    scrub,
    redactions: () => ({ ...counts }),
  };
};

export type Scrubber = ReturnType<typeof makeScrubber>;
