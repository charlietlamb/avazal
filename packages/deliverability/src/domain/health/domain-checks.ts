import type { HealthItem } from "@avazal/schema/mail/sending/deliverability";
import { dkimHost, dkimItem } from "../dns/dkim";
import { dmarcHost, dmarcItem } from "../dns/dmarc";
import { answerOf, type DnsAnswers, type Lookup, lookupKey } from "../dns/dns";
import { evaluateSpf } from "../dns/spf";
import { spfItem } from "../dns/spf-item";

const MANAGED_BY_GOOGLE = new Set(["gmail.com", "googlemail.com"]);

export const isManagedByGoogle = (domain: string) =>
  MANAGED_BY_GOOGLE.has(domain.toLowerCase());

export const domainOf = (email: string) =>
  (email.split("@").at(-1) ?? "").trim().toLowerCase();

const managedItem = (domain: string): HealthItem => ({
  id: "managed_by_google",
  state: "not_applicable",
  title: "Managed by Google",
  detail: `Google manages SPF, DKIM, and DMARC for ${domain}. There's nothing to set up.`,
  evidence: domain,
});

const rootLookups = (domain: string): readonly Lookup[] => [
  { type: "txt", host: domain },
  { type: "txt", host: dkimHost(domain) },
  { type: "txt", host: dmarcHost(domain) },
];

export const pendingLookups = (
  domain: string,
  answers: DnsAnswers
): readonly Lookup[] => {
  if (isManagedByGoogle(domain)) {
    return [];
  }
  const roots = rootLookups(domain).filter(
    (lookup) => answerOf(answers, lookup) === undefined
  );
  if (roots.length > 0) {
    return roots;
  }
  const spf = evaluateSpf(domain, answers);
  if (spf._tag === "Done") {
    return [];
  }
  return [
    ...new Map(
      spf.lookups.map((lookup) => [lookupKey(lookup), lookup])
    ).values(),
  ];
};

export const domainChecks = (
  domain: string,
  answers: DnsAnswers
): readonly HealthItem[] => {
  if (isManagedByGoogle(domain)) {
    return [managedItem(domain)];
  }
  const spf = evaluateSpf(domain, answers);
  return [
    spfItem(domain, spf._tag === "Done" ? spf.result : { _tag: "Unreachable" }),
    dkimItem(
      domain,
      answerOf(answers, { type: "txt", host: dkimHost(domain) })
    ),
    dmarcItem(
      domain,
      answerOf(answers, { type: "txt", host: dmarcHost(domain) })
    ),
  ];
};
