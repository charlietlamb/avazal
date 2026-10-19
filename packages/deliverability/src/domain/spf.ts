import type { HealthItem } from "@avazal/schema/deliverability";
import { Either } from "effect";
import { answerOf, type DnsAnswers, type Lookup } from "./dns";

const GOOGLE_SPF_INCLUDE = "_spf.google.com";
const MAX_DNS_LOOKUPS = 10;
const MAX_VOID_LOOKUPS = 2;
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
const WHITESPACE = /\s+/;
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

const ALL_TERM = /^[+\-~?]?all$/i;

const proposeSpf = (records: readonly string[]) => {
  const terms = [
    ...new Set(
      records.flatMap((record) =>
        record
          .trim()
          .split(WHITESPACE)
          .slice(1)
          .filter((term) => term && !ALL_TERM.test(term))
      )
    ),
  ];
  const google = `include:${GOOGLE_SPF_INCLUDE}`;
  const withGoogle = terms.some((term) => term.toLowerCase() === google)
    ? terms
    : [...terms, google];
  const strict = records.some((record) =>
    record.toLowerCase().split(WHITESPACE).includes("-all")
  );
  return ["v=spf1", ...withGoogle, strict ? "-all" : "~all"].join(" ");
};

const TITLE = "SPF";

const fixAt = (domain: string, summary: string, value: string) => ({
  summary,
  record: { type: "TXT" as const, host: domain, value },
});

export const spfItem = (domain: string, result: SpfResult): HealthItem => {
  switch (result._tag) {
    case "Unreachable":
      return {
        id: "spf",
        state: "not_enough_data",
        title: TITLE,
        detail: `Couldn't look up the SPF record for ${domain}. Try again in a minute.`,
        evidence: "DNS lookup failed",
      };
    case "NoRecord":
      return {
        id: "spf",
        state: "action",
        title: TITLE,
        detail: `${domain} has no SPF record, so receivers can't tell that Google is allowed to send for it.`,
        evidence: `No TXT record starting v=spf1 at ${domain}`,
        fix: fixAt(
          domain,
          `Add this TXT record at the root of ${domain}.`,
          proposeSpf([])
        ),
      };
    case "Multiple":
      return {
        id: "spf",
        state: "action",
        title: TITLE,
        detail: `${domain} has ${result.records.length} SPF records. Receivers treat more than one as an error and ignore all of them.`,
        evidence: result.records.join("\n"),
        fix: fixAt(
          domain,
          "Replace them with this single TXT record.",
          proposeSpf(result.records)
        ),
      };
    case "Invalid":
      return {
        id: "spf",
        state: "action",
        title: TITLE,
        detail: `The SPF record has a term receivers can't read, "${result.term}", so they treat it as an error.`,
        evidence: result.record,
        fix: fixAt(
          domain,
          "Replace it with this record, then add back any other senders with valid terms.",
          proposeSpf([result.record.replace(result.term, "")])
        ),
      };
    case "Evaluated":
      return evaluatedItem(domain, result);
    default:
      return result;
  }
};

const evaluatedItem = (
  domain: string,
  result: Extract<SpfResult, { _tag: "Evaluated" }>
): HealthItem => {
  const evidence = `${result.record}\n${result.lookups} of ${MAX_DNS_LOOKUPS} DNS lookups`;
  const base = { id: "spf" as const, title: TITLE, evidence };
  if (result.lookups > MAX_DNS_LOOKUPS) {
    return {
      ...base,
      state: "action",
      detail: `SPF needs ${result.lookups} DNS lookups. Receivers stop at ${MAX_DNS_LOOKUPS} and fail the check.`,
      fix: {
        summary:
          "Remove includes for services that no longer send for you, or replace them with ip4: and ip6: ranges.",
      },
    };
  }
  if (result.voids > MAX_VOID_LOOKUPS) {
    return {
      ...base,
      state: "action",
      detail: `${result.voids} SPF lookups return nothing. Receivers fail the check after ${MAX_VOID_LOOKUPS}.`,
      fix: {
        summary:
          "Remove the includes and mechanisms that point at missing names.",
      },
    };
  }
  if (!result.includesGoogle) {
    return {
      ...base,
      state: "action",
      detail: `SPF doesn't include Google Workspace, so mail Gmail sends for ${domain} fails SPF.`,
      fix: fixAt(
        domain,
        "Change the SPF record to this.",
        proposeSpf([result.record])
      ),
    };
  }
  if (result.all === "+") {
    return {
      ...base,
      state: "action",
      detail: "The record ends +all, which lets anyone send as you.",
      fix: fixAt(
        domain,
        "Change the SPF record to this.",
        proposeSpf([result.record])
      ),
    };
  }
  if (result.all !== "~" && result.all !== "-") {
    return {
      ...base,
      state: "watch",
      detail:
        "The record doesn't end ~all or -all, so receivers can't tell mail from other servers is unauthorised.",
      fix: fixAt(
        domain,
        "Change the SPF record to this.",
        proposeSpf([result.record])
      ),
    };
  }
  return {
    ...base,
    state: "good",
    detail: `Google Workspace is allowed to send for ${domain}.`,
  };
};
