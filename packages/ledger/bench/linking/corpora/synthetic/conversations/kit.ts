import { type FixtureEvent, orgId } from "../../../../fixtures/fixture-event";
import type { HardShared } from "../../../../fixtures/linking/hard-set";
import type { CorpusItem, CorpusLink } from "../../../corpus";
import { casual, say as fill, type Vars } from "../bank";
import { makeRng } from "../prng";
import { makePerson } from "../roster";
import type { Channel, Org } from "../types";
import type { SplitConfig } from "./config";
import { type Concept, conceptsOf } from "./lexicon";

const PEOPLE = 8;
const ORG_FLOOR = 300;

export interface ItemRecord {
  readonly category: string;
  readonly decoyKind?: string;
  readonly events: string[];
  readonly id: string;
  readonly subjects: Set<string>;
}

export interface Kit {
  readonly channels: readonly Channel[];
  readonly config: SplitConfig;
  readonly events: FixtureEvent[];
  readonly items: ItemRecord[];
  readonly links: CorpusLink[];
  readonly org: Org;
  readonly pool: Concept[];
  readonly prNumber: { value: number };
  readonly shared: HardShared[];
}

export const makeKit = (config: SplitConfig, index: number): Kit => {
  const slug = config.orgs[index] as string;
  const rng = makeRng(`conversations/${config.split}/${slug}`);
  const n = config.base + index;
  const id = orgId(n);
  const slackTeam = `T${rng.hex(8).toUpperCase()}`;
  const channel = (name: string): Channel => ({
    name,
    id: `C${rng.hex(8).toUpperCase()}`,
  });
  const channels = rng
    .shuffle(config.lexicon.channels)
    .slice(0, 4)
    .map(channel);
  const org: Org = {
    id,
    index,
    n,
    rng,
    slackTeam,
    slug,
    split: config.split,
    counter: { value: 0 },
    general: channel("eng"),
    history: [],
    pools: new Map(),
    shipped: [],
    standup: channel("standup"),
    taken: new Set(),
    teams: [],
    templates: config.voice(),
    workspace: slug,
    people: Array.from({ length: PEOPLE }, (_, person) =>
      makePerson(rng, id, slug, slackTeam, (n - ORG_FLOOR) * PEOPLE + person)
    ),
    repos: rng
      .shuffle(config.lexicon.repos)
      .slice(0, 3)
      .map((name) => ({ name, owner: slug, full: `${slug}/${name}` })),
  };
  return {
    channels: [org.general, ...channels],
    config,
    org,
    events: [],
    items: [],
    links: [],
    pool: rng.shuffle(conceptsOf(config.lexicon)),
    prNumber: { value: 20 + rng.int(40) },
    shared: [],
  };
};

export const say = ({ org }: Kit, kind: string, vars: Vars = {}) =>
  casual(org.rng, fill(org.templates, org.rng, kind, vars));

export const sayPlain = ({ org }: Kit, kind: string, vars: Vars = {}) =>
  fill(org.templates, org.rng, kind, vars);

export const itemsOf = (kit: Kit): CorpusItem[] =>
  kit.items.map(({ id, category, decoyKind, events, subjects }) => ({
    id,
    category,
    events,
    decoy: decoyKind !== undefined,
    ...(decoyKind === undefined ? {} : { decoyKind }),
    orgId: kit.org.id,
    split: kit.config.split,
    subjects: [...subjects],
  }));
