import {
  emailDomain,
  isFreeEmailDomain,
} from "@avazal/schema/mail/sending/email-domain";

const AUTOMATED_LOCAL =
  /^(no-?reply|do-?not-?reply|notifications?|mailer-daemon|bounces?|postmaster)([+.-]|$)/;

export const normalizeAddress = (address: string) =>
  address.trim().toLowerCase();

export const domainOf = (address: string) => emailDomain(address) ?? "";

export const isWorkDomain = (domain: string) =>
  domain !== "" && !isFreeEmailDomain(domain);

export interface Candidate {
  readonly address: string;
  readonly bulk: boolean;
  readonly met: boolean;
  readonly ownerAddresses: readonly string[];
  readonly wroteTo: boolean;
}

const isAutomated = (address: string) =>
  AUTOMATED_LOCAL.test(normalizeAddress(address).split("@")[0] ?? "");

export const eligible = (candidate: Candidate) => {
  const address = normalizeAddress(candidate.address);
  const owners = candidate.ownerAddresses.map(normalizeAddress);
  return !(
    owners.includes(address) ||
    isAutomated(address) ||
    candidate.bulk ||
    !(candidate.wroteTo || candidate.met)
  );
};
