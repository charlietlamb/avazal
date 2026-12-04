import { orgId } from "../../../fixtures/fixture-event";
import { type Concept, concepts, type Domain } from "./bank";
import { makeRng } from "./prng";
import { makePerson } from "./roster";
import {
  ORG_BASE,
  orgNumber,
  PEOPLE_PER_ORG,
  SPLITS,
  type SyntheticSplit,
  splitLabel,
} from "./splits";
import type { Channel, Org, Team } from "./types";

const REPO_NAMES = [
  "api",
  "web",
  "mobile",
  "infra",
  "worker",
  "dashboard",
  "sdk",
  "platform",
  "gateway",
  "pipeline",
];

export interface Near {
  readonly concept: Concept;
  readonly vary: "change" | "scope";
}

export const makeOrg = (split: SyntheticSplit, index: number): Org => {
  const config = SPLITS[split];
  const slug = config.names[index] as string;
  const rng = makeRng(`${split}/${slug}`);
  const n = orgNumber(split, index);
  const id = orgId(n);
  const slackTeam = `T${rng.hex(8).toUpperCase()}`;
  const channel = (name: string): Channel => ({
    name,
    id: `C${rng.hex(8).toUpperCase()}`,
  });
  const start = (index * config.stride) % config.domains.length;
  const domains = [
    ...config.domains.slice(start),
    ...config.domains.slice(0, start),
  ].slice(0, config.take);
  const teams: Team[] = domains.map((domain) => {
    const code = domain.codes[index % domain.codes.length] as string;
    return {
      domain,
      code: index < domain.codes.length ? code : `${code}Z`,
      channel: channel(`${domain.name}-eng`),
    };
  });
  return {
    id,
    index,
    n,
    rng,
    slackTeam,
    slug,
    split: splitLabel(split),
    teams,
    counter: { value: 0 },
    general: channel("eng"),
    history: [],
    pools: new Map(),
    shipped: [],
    standup: channel("standup"),
    taken: new Set(),
    templates: config.templates,
    workspace: slug,
    people: Array.from({ length: PEOPLE_PER_ORG }, (_, person) =>
      makePerson(
        rng,
        id,
        slug,
        slackTeam,
        (n - ORG_BASE) * PEOPLE_PER_ORG + person
      )
    ),
    repos: rng
      .shuffle(REPO_NAMES)
      .slice(0, rng.range(3, 4))
      .map((name) => ({ name, owner: slug, full: `${slug}/${name}` })),
  };
};

export const fresh = (org: Org, scope: string, max: number) => {
  let value: number;
  do {
    value = 10 + org.rng.int(max);
  } while (org.taken.has(`${scope}#${value}`));
  org.taken.add(`${scope}#${value}`);
  return value;
};

const sibling =
  ({ concept, vary }: Near) =>
  (candidate: Concept) =>
    candidate.entity === concept.entity &&
    (vary === "change"
      ? candidate.scope === concept.scope && candidate.change !== concept.change
      : candidate.change === concept.change &&
        candidate.scope !== concept.scope);

export const takeConcept = (org: Org, domain: Domain, near?: Near) => {
  let pool = org.pools.get(domain.name);
  if (!pool) {
    pool = org.rng.shuffle(concepts(domain));
    org.pools.set(domain.name, pool);
  }
  const found = near ? pool.findIndex(sibling(near)) : 0;
  const [concept] = pool.splice(Math.max(found, 0), 1);
  if (!concept) {
    throw new Error(`concept pool exhausted for ${domain.name}`);
  }
  return concept;
};
