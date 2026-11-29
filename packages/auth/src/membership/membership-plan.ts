import { joinableDomain } from "../organizations/email-domain";

export interface MembershipFacts {
  readonly domainOrganizationId: string | undefined;
  readonly guest: boolean;
  readonly teamOrganizationId: string | undefined;
}

export type MembershipPlan =
  | { readonly _tag: "Join"; readonly organizationId: string }
  | { readonly _tag: "Create" }
  | { readonly _tag: "Guest" };

export interface NewUser {
  readonly email: string;
  readonly emailVerified: boolean;
  readonly name: string;
}

export const autoJoinLookupDomain = (user: NewUser) =>
  user.emailVerified ? joinableDomain(user.email) : null;

export const planMembership = (facts: MembershipFacts): MembershipPlan => {
  const joinable = facts.teamOrganizationId ?? facts.domainOrganizationId;
  if (joinable) {
    return { _tag: "Join", organizationId: joinable };
  }
  return facts.guest ? { _tag: "Guest" } : { _tag: "Create" };
};

const WHITESPACE = /\s+/;

const capitalize = (word: string) =>
  word.charAt(0).toUpperCase() + word.slice(1);

export const workspaceName = (user: NewUser) => {
  const domain = joinableDomain(user.email);
  if (domain) {
    return capitalize(domain.split(".")[0] ?? domain);
  }
  const first = user.name.trim().split(WHITESPACE)[0];
  return first ? `${first}'s workspace` : "My workspace";
};

const NOT_SLUG = /[^a-z0-9]+/g;
const EDGE_DASHES = /^-+|-+$/g;

export const workspaceSlug = (name: string, suffix: string) => {
  const base = name
    .toLowerCase()
    .replace(NOT_SLUG, "-")
    .replace(EDGE_DASHES, "")
    .slice(0, 40);
  return base ? `${base}-${suffix}` : suffix;
};
