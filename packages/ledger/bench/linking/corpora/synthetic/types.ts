import type { FixtureEvent } from "../../../fixtures/fixture-event";
import type { HardPerson } from "../../../fixtures/linking/hard-set";
import type {
  Corpus,
  CorpusItem,
  CorpusLink,
  CorpusRel,
  CorpusSplit,
} from "../../corpus";
import type { Concept, Domain, Templates } from "./bank";
import type { Rng } from "./prng";

export interface Person {
  readonly agent: string;
  readonly email: string;
  readonly first: string;
  readonly git: readonly { readonly email: string; readonly key: string }[];
  readonly github: string;
  readonly linear: string;
  readonly name: string;
  readonly slack: string;
  readonly truth: HardPerson;
  readonly verified: boolean;
}

export interface Channel {
  readonly id: string;
  readonly name: string;
}

export interface Repo {
  readonly full: string;
  readonly name: string;
  readonly owner: string;
}

export interface Team {
  readonly channel: Channel;
  readonly code: string;
  readonly domain: Domain;
}

export interface Recent {
  readonly itemId: string;
  readonly key?: string;
  readonly number?: number;
  readonly t: number;
  readonly title: string;
  readonly url?: string;
}

export interface Shipped {
  readonly itemId: string;
  readonly mergedAt: number;
  readonly number: number;
  readonly repo: Repo;
  readonly sha: string;
  readonly subject: string;
  readonly summary: string;
  readonly url: string;
}

export interface Org {
  readonly counter: { value: number };
  readonly general: Channel;
  readonly history: Recent[];
  readonly id: string;
  readonly index: number;
  readonly n: number;
  readonly people: readonly Person[];
  readonly pools: Map<string, Concept[]>;
  readonly repos: readonly Repo[];
  readonly rng: Rng;
  readonly shipped: Shipped[];
  readonly slackTeam: string;
  readonly slug: string;
  readonly split: CorpusSplit;
  readonly standup: Channel;
  readonly taken: Set<string>;
  readonly teams: readonly Team[];
  readonly templates: Templates;
  readonly workspace: string;
}

export interface Message {
  readonly by: Person;
  readonly files?: readonly {
    readonly mimetype: string;
    readonly name: string;
    readonly title: string;
  }[];
  readonly t: number;
  readonly text: string;
}

export interface TicketFacts {
  readonly assignee: Person;
  readonly createdAt: number;
  readonly creator: Person;
  readonly key: string;
  readonly subject: string;
  readonly url: string;
}

export interface PrFacts {
  readonly author: Person;
  readonly branch: string;
  readonly mergedAt: number;
  readonly number: number;
  readonly openedAt: number;
  readonly repo: Repo;
  readonly sha: string;
  readonly subject: string;
  readonly url: string;
}

export interface Built {
  readonly concept: Concept;
  readonly end: number;
  readonly id: string;
  readonly prs: readonly PrFacts[];
  readonly threads: readonly (readonly Message[])[];
  readonly ticket?: TicketFacts;
}

export interface Ctx {
  readonly concept: Concept;
  readonly draft: Draft;
  readonly org: Org;
}

export interface Draft {
  readonly events: FixtureEvent[];
  readonly id: string;
  readonly link: (
    from: FixtureEvent,
    to: string,
    rel: CorpusRel,
    evidence: string
  ) => void;
  readonly links: CorpusLink[];
  readonly push: (event: FixtureEvent) => FixtureEvent;
}

export interface Out {
  readonly events: FixtureEvent[];
  readonly items: CorpusItem[];
  readonly links: CorpusLink[];
  readonly shared: Corpus["shared"][number][];
}
