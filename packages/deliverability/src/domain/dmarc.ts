import type { HealthItem } from "@avazal/schema/deliverability";
import { Either } from "effect";
import type { DnsAnswer } from "./dns";

const DMARC_PREFIX = /^v=DMARC1(\s*;|\s*$)/i;
const TAG_SEPARATOR = /;\s*/;
const POLICIES = new Set(["none", "quarantine", "reject"]);
const STRENGTH: Record<string, number> = { none: 0, quarantine: 1, reject: 2 };
const TRAILING_SEPARATOR = /;?\s*$/;
const SUBDOMAIN_POLICY = /;\s*sp=[^;]*/i;

export const dmarcHost = (domain: string) => `_dmarc.${domain}`;

const parseTags = (record: string) =>
  new Map(
    record
      .split(TAG_SEPARATOR)
      .map((pair) => pair.trim())
      .filter(Boolean)
      .map((pair) => {
        const at = pair.indexOf("=");
        return [
          pair
            .slice(0, at === -1 ? pair.length : at)
            .trim()
            .toLowerCase(),
          at === -1 ? "" : pair.slice(at + 1).trim(),
        ] as const;
      })
  );

const TITLE = "DMARC";

const starterRecord = (domain: string) =>
  `v=DMARC1; p=none; rua=mailto:dmarc@${domain}`;

const recordFix = (domain: string, summary: string, value: string) => ({
  summary,
  record: { type: "TXT" as const, host: dmarcHost(domain), value },
});

const withTag = (record: string, tag: string, value: string) =>
  `${record.trim().replace(TRAILING_SEPARATOR, "")}; ${tag}=${value}`;

export const dmarcItem = (
  domain: string,
  answer: DnsAnswer | undefined
): HealthItem => {
  const host = dmarcHost(domain);
  const base = { id: "dmarc" as const, title: TITLE };
  if (answer === undefined || Either.isLeft(answer)) {
    return {
      ...base,
      state: "not_enough_data",
      detail: `Couldn't look up the DMARC record for ${domain}. Try again in a minute.`,
      evidence: "DNS lookup failed",
    };
  }
  const records = answer.right.filter((value) =>
    DMARC_PREFIX.test(value.trim())
  );
  const [record] = records;
  if (record === undefined) {
    return {
      ...base,
      state: "action",
      detail: `${domain} has no DMARC record. Gmail and Yahoo require one from bulk senders, and receivers trust mail without it less.`,
      evidence: `No TXT record starting v=DMARC1 at ${host}`,
      fix: recordFix(
        domain,
        "Add this TXT record. Use a mailbox you read for the reports.",
        starterRecord(domain)
      ),
    };
  }
  const evidence = `${host}\n${records.join("\n")}`;
  if (records.length > 1) {
    return {
      ...base,
      state: "action",
      detail: `${domain} has ${records.length} DMARC records. Receivers ignore all of them when there's more than one.`,
      evidence,
      fix: recordFix(domain, "Keep only this record.", record),
    };
  }
  const tags = parseTags(record);
  const policy = (tags.get("p") ?? "").toLowerCase();
  if (!POLICIES.has(policy)) {
    return {
      ...base,
      state: "action",
      detail: "The DMARC record has no valid policy, so receivers ignore it.",
      evidence,
      fix: recordFix(
        domain,
        "Replace it with this record.",
        starterRecord(domain)
      ),
    };
  }
  if (!tags.has("rua")) {
    return {
      ...base,
      state: "watch",
      detail:
        "The record has no rua= address, so nobody receives the reports that show who sends as you.",
      evidence,
      fix: recordFix(
        domain,
        "Add a report address. Use a mailbox you read.",
        withTag(record, "rua", `mailto:dmarc@${domain}`)
      ),
    };
  }
  const subdomainPolicy = (tags.get("sp") ?? policy).toLowerCase();
  if (
    POLICIES.has(subdomainPolicy) &&
    (STRENGTH[subdomainPolicy] ?? 0) < (STRENGTH[policy] ?? 0)
  ) {
    return {
      ...base,
      state: "watch",
      detail: `Subdomains use sp=${subdomainPolicy}, weaker than p=${policy}, so anyone can send from a made-up subdomain of ${domain}.`,
      evidence,
      fix: recordFix(
        domain,
        "Remove sp= so subdomains follow the main policy.",
        record.replace(SUBDOMAIN_POLICY, "")
      ),
    };
  }
  return {
    ...base,
    state: "good",
    detail:
      policy === "none"
        ? "DMARC is monitoring only. Move to p=quarantine after a few weeks of clean reports."
        : `DMARC asks receivers to ${policy} mail that fails authentication.`,
    evidence,
  };
};
