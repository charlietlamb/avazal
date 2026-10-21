const AUTOMATED_LOCAL =
  /^(no-?reply|do-?not-?reply|notifications?|mailer-daemon|bounces?|postmaster)([+.-]|$)/;

const FREE_MAIL = new Set([
  "gmail.com",
  "googlemail.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "yahoo.com",
  "icloud.com",
  "me.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
  "fastmail.com",
  "hey.com",
]);

export const normalizeAddress = (address: string) =>
  address.trim().toLowerCase();

export const domainOf = (address: string) =>
  normalizeAddress(address).split("@")[1] ?? "";

export const isFreeMail = (domain: string) => FREE_MAIL.has(domain);

export interface Candidate {
  readonly address: string;
  readonly bulk: boolean;
  readonly met: boolean;
  readonly ownerAddresses: readonly string[];
  readonly wroteTo: boolean;
}

export type Eligibility =
  | { readonly _tag: "Ineligible" }
  | { readonly _tag: "Eligible"; readonly internal: boolean };

const INELIGIBLE: Eligibility = { _tag: "Ineligible" };

export const isAutomated = (address: string) =>
  AUTOMATED_LOCAL.test(normalizeAddress(address).split("@")[0] ?? "");

export const eligibility = (candidate: Candidate): Eligibility => {
  const address = normalizeAddress(candidate.address);
  const owners = candidate.ownerAddresses.map(normalizeAddress);
  if (
    owners.includes(address) ||
    isAutomated(address) ||
    candidate.bulk ||
    !(candidate.wroteTo || candidate.met)
  ) {
    return INELIGIBLE;
  }
  const domain = domainOf(address);
  return {
    _tag: "Eligible",
    internal: !isFreeMail(domain) && owners.some((o) => domainOf(o) === domain),
  };
};
