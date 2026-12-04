import { tech } from "./bank";
import { fresh } from "./orgs";
import { slug } from "./providers";
import type { Spec } from "./spec-types";
import type { Ctx, Org, Person, Repo } from "./types";

const PREFIXES = ["feat", "fix", "chore"];

export const allocate = (org: Org, repo: Repo, forced?: number) => {
  const scope = repo.full;
  if (forced !== undefined && !org.taken.has(`${scope}#${forced}`)) {
    org.taken.add(`${scope}#${forced}`);
    return forced;
  }
  return fresh(org, scope, 4000);
};

const uniqueBranch = (org: Org, repo: Repo, base: string) => {
  let name = base;
  for (let suffix = 2; org.taken.has(`${repo.full}@${name}`); suffix++) {
    name = `${base}-${suffix}`;
  }
  org.taken.add(`${repo.full}@${name}`);
  return name;
};

export const branchOf = (
  { org, concept }: Ctx,
  spec: Spec,
  repo: Repo,
  author: Person,
  keyed: string,
  first: boolean
) => {
  if (first && spec.branch) {
    return spec.branch;
  }
  const stem = slug(tech(concept, 1).split(" ").slice(0, 6).join(" "));
  const prefix = org.rng.chance(0.6) ? org.rng.pick(PREFIXES) : author.first;
  return uniqueBranch(org, repo, spec.branch ?? `${prefix}/${keyed}${stem}`);
};
