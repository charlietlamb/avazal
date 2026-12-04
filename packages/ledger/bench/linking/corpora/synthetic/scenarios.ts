import type { Corpus } from "../../corpus";
import { devReferences } from "./scenarios-dev";
import { devConversation } from "./scenarios-dev-conversation";
import { devWorkflow } from "./scenarios-dev-workflow";
import {
  type Scenario,
  type ScenarioSplit,
  scenarioDraft,
} from "./scenarios-draft";
import { testReferences } from "./scenarios-test-cases";
import { testConversation } from "./scenarios-test-conversation";
import { testWorkflow } from "./scenarios-test-workflow";

const devCases = { ...devReferences, ...devWorkflow, ...devConversation };
const cases = {
  dev: devCases,
  test: { ...testReferences, ...testWorkflow, ...testConversation },
} satisfies Record<ScenarioSplit, Record<keyof typeof devCases, Scenario>>;

export const scenarioFamily = (category: string) =>
  category.split("/", 1)[0] ?? category;

export const makeScenarioCorpus = (split: "dev" | "test"): Corpus => {
  const dev = split === "dev";
  const groups = Object.entries(cases[split]).map(
    ([category, build], index) => {
      const start = Date.UTC(2026, dev ? 2 : 6, index + 1);
      const draft = scenarioDraft(
        split,
        category,
        (dev ? 7100 : 8100) + index,
        start
      );
      build(draft);
      return draft;
    }
  );
  return {
    name: `scenarios-${split}`,
    actors: [],
    people: [],
    events: groups
      .flatMap(({ events }) => events)
      .sort((a, b) => a.input.occurredAt.localeCompare(b.input.occurredAt)),
    links: groups.flatMap(({ links }) => links),
    shared: groups.flatMap(({ shared }) => shared),
    workItems: groups.flatMap(({ workItems }) => workItems),
  };
};
