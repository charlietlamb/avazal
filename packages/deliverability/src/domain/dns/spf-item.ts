import type { HealthItem } from "@avazal/schema/mail/sending/deliverability";
import {
  GOOGLE_SPF_INCLUDE,
  MAX_DNS_LOOKUPS,
  MAX_VOID_LOOKUPS,
  type SpfResult,
  WHITESPACE,
} from "./spf";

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
