import { Either } from "effect";
import { answerOf, type DnsAnswers, type Lookup } from "./dns";

export const GOOGLE_SPF_INCLUDE = "_spf.google.com";
export const MAX_DNS_LOOKUPS = 10;
export const MAX_VOID_LOOKUPS = 2;
const MAX_DEPTH = 10;

type Qualifier = "+" | "-" | "~" | "?";

export type SpfResult =
  | { readonly _tag: "Unreachable" }
  | { readonly _tag: "NoRecord" }
  | { readonly _tag: "Multiple"; readonly records: readonly string[] }
  | {
      readonly _tag: "Invalid";
      readonly record: string;
      readonly term: string;
    }
  | {
      readonly _tag: "Evaluated";
      readonly all: Qualifier | undefined;
      readonly includesGoogle: boolean;
      readonly lookups: number;
      readonly record: string;
      readonly voids: number;
    };

export type SpfEvaluation =
  | { readonly _tag: "NeedsLookups"; readonly lookups: readonly Lookup[] }
  | { readonly _tag: "Done"; readonly result: SpfResult };

const SPF_PREFIX = /^v=spf1(\s|$)/i;
export const WHITESPACE = /\s+/;
const DNS_MECHANISMS = new Set(["include", "a", "mx", "ptr", "exists"]);
const PLAIN_MECHANISMS = new Set(["ip4", "ip6", "all"]);
const NAME_END = /[:=/]/;

const spfRecords = (values: readonly string[]) =>
  values.filter((value) => SPF_PREFIX.test(value.trim()));

interface Term {
  readonly name: string;
  readonly qualifier: Qualifier;
  readonly raw: string;
  readonly separator: string;
  readonly value: string | undefined;
}

const qualifierOf = (character: string | undefined): Qualifier | undefined => {
  switch (character) {
    case "+":
    case "-":
    case "~":
    case "?":
      return character;
    default:
      return;
  }
};

const parseTerm = (raw: string): Term => {
  const explicit = qualifierOf(raw[0]);
  const qualifier = explicit ?? "+";
  const body = explicit ? raw.slice(1) : raw;
  const end = body.search(NAME_END);
  const name = (end === -1 ? body : body.slice(0, end)).toLowerCase();
  const separator = end === -1 ? "" : (body[end] ?? "");
  const rest = end === -1 ? undefined : body.slice(end + 1);
  const value =
    separator === "/" || rest === undefined
      ? undefined
      : (rest.split("/")[0] ?? rest);
  return { raw, qualifier, name, separator, value };
};

const termsOf = (record: string) =>
  record.trim().split(WHITESPACE).slice(1).filter(Boolean).map(parseTerm);

interface Walk {
  failed: boolean;
  includesGoogle: boolean;
  invalid: string | undefined;
  lookups: number;
  missing: Lookup[];
  voids: number;
}

const resolved = (walk: Walk, answers: DnsAnswers, lookup: Lookup) => {
  const answer = answerOf(answers, lookup);
  if (answer === undefined) {
    walk.missing.push(lookup);
    return;
  }
  if (Either.isLeft(answer)) {
    walk.failed = true;
    return;
  }
  return answer.right;
};

const countTarget = (walk: Walk, answers: DnsAnswers, lookup: Lookup): void => {
  if (lookup.host.includes("%")) {
    return;
  }
  const values = resolved(walk, answers, lookup);
  if (values !== undefined && values.length === 0) {
    walk.voids += 1;
  }
};

const isModifier = (term: Term) => term.separator === "=";

const walkMechanism = (
  walk: Walk,
  answers: DnsAnswers,
  host: string,
  term: Term,
  depth: number
) => {
  if (!DNS_MECHANISMS.has(term.name)) {
    walk.invalid = term.raw;
    return;
  }
  walk.lookups += 1;
  const target = (term.value ?? host).toLowerCase();
  switch (term.name) {
    case "include":
      if (term.value === undefined) {
        walk.invalid = term.raw;
        return;
      }
      walk.includesGoogle ||= target === GOOGLE_SPF_INCLUDE;
      walkInclude(walk, answers, target, depth);
      return;
    case "a":
    case "exists":
      countTarget(walk, answers, { type: "a", host: target });
      return;
    case "mx":
      countTarget(walk, answers, { type: "mx", host: target });
      return;
    default:
      return;
  }
};

const walkRecord = (
  walk: Walk,
  answers: DnsAnswers,
  host: string,
  record: string,
  depth: number
): Qualifier | undefined => {
  let all: Qualifier | undefined;
  let redirect: string | undefined;
  for (const term of termsOf(record)) {
    if (walk.lookups > MAX_DNS_LOOKUPS || walk.invalid) {
      return all;
    }
    if (isModifier(term)) {
      redirect = term.name === "redirect" ? term.value : redirect;
    } else if (term.name === "all") {
      all = term.qualifier;
    } else if (!PLAIN_MECHANISMS.has(term.name)) {
      walkMechanism(walk, answers, host, term, depth);
    }
  }
  if (redirect !== undefined && all === undefined && !walk.invalid) {
    walk.lookups += 1;
    return walkInclude(walk, answers, redirect.toLowerCase(), depth);
  }
  return all;
};

const walkInclude = (
  walk: Walk,
  answers: DnsAnswers,
  host: string,
  depth: number
): Qualifier | undefined => {
  if (depth >= MAX_DEPTH || host.includes("%")) {
    return;
  }
  const values = resolved(walk, answers, { type: "txt", host });
  if (values === undefined) {
    return;
  }
  const [record] = spfRecords(values);
  if (record === undefined) {
    walk.voids += 1;
    return;
  }
  return walkRecord(walk, answers, host, record, depth + 1);
};

export const evaluateSpf = (
  domain: string,
  answers: DnsAnswers
): SpfEvaluation => {
  const walk: Walk = {
    failed: false,
    includesGoogle: false,
    invalid: undefined,
    lookups: 0,
    missing: [],
    voids: 0,
  };
  const root = resolved(walk, answers, { type: "txt", host: domain });
  if (walk.missing.length > 0) {
    return { _tag: "NeedsLookups", lookups: walk.missing };
  }
  if (root === undefined) {
    return { _tag: "Done", result: { _tag: "Unreachable" } };
  }
  const records = spfRecords(root);
  const [record] = records;
  if (record === undefined) {
    return { _tag: "Done", result: { _tag: "NoRecord" } };
  }
  if (records.length > 1) {
    return { _tag: "Done", result: { _tag: "Multiple", records } };
  }
  const all = walkRecord(walk, answers, domain, record, 0);
  if (walk.missing.length > 0) {
    return { _tag: "NeedsLookups", lookups: walk.missing };
  }
  if (walk.failed) {
    return { _tag: "Done", result: { _tag: "Unreachable" } };
  }
  if (walk.invalid !== undefined) {
    return {
      _tag: "Done",
      result: { _tag: "Invalid", record, term: walk.invalid },
    };
  }
  return {
    _tag: "Done",
    result: {
      _tag: "Evaluated",
      record,
      all,
      includesGoogle: walk.includesGoogle,
      lookups: walk.lookups,
      voids: walk.voids,
    },
  };
};
