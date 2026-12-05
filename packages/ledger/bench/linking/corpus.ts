import type { FixtureEvent } from "../fixtures/fixture-event";
import type {
  FixtureSplit,
  HardActorTruth,
  HardPerson,
  HardShared,
} from "../fixtures/linking/hard-set";
import { toLinkInputs } from "./link-inputs";
import { truthOf } from "./truth";

export type CorpusSplit = FixtureSplit;

export type CorpusRel =
  | "discusses"
  | "implements"
  | "touches"
  | "refs"
  | "child_of"
  | "ships"
  | "contains";

export interface CorpusItem {
  readonly category: string;
  readonly decoy: boolean;
  readonly decoyKind?: string;
  readonly events: readonly string[];
  readonly id: string;
  readonly orgId: string;
  readonly split: CorpusSplit;
  readonly subjects: readonly string[];
}

export interface CorpusLink {
  readonly evidence: string;
  readonly from: string;
  readonly rel?: CorpusRel;
  readonly to: string;
  readonly workItem: string;
}

export interface Corpus {
  readonly actors: readonly HardActorTruth[];
  readonly events: readonly FixtureEvent[];
  readonly links: readonly CorpusLink[];
  readonly name: string;
  readonly people: readonly HardPerson[];
  readonly shared: readonly HardShared[];
  readonly workItems: readonly CorpusItem[];
}

export const worldOf = (corpus: Corpus) => {
  const { inputs, byKey } = toLinkInputs(corpus.events);
  return { set: corpus, inputs, truth: truthOf(corpus, byKey) };
};

export type World = ReturnType<typeof worldOf>;
