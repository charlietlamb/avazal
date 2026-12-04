import type { Corpus } from "../../corpus";
import { holdoutConversation } from "./holdout-conversation";
import { holdoutReal } from "./holdout-real";
import { holdoutWorkflow } from "./holdout-workflow";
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
} satisfies Record<
  Exclude<ScenarioSplit, "holdout">,
  Record<keyof typeof devCases, Scenario>
>;
const holdoutCases: Record<string, Scenario> = {
  ...holdoutConversation,
  ...holdoutWorkflow,
  ...holdoutReal,
};
const layout = {
  dev: { org: 7100, month: 2 },
  test: { org: 8100, month: 6 },
  holdout: { org: 9100, month: 8 },
} as const satisfies Record<ScenarioSplit, object>;

export const scenarioFamily = (category: string) =>
  category.split("/", 1)[0] ?? category;

export const makeScenarioCorpus = (split: ScenarioSplit): Corpus => {
  const { org, month } = layout[split];
  const groups = Object.entries(
    split === "holdout" ? holdoutCases : cases[split]
  ).map(([category, build], index) => {
    const draft = scenarioDraft(
      split,
      category,
      org + index,
      Date.UTC(2026, month, index + 1)
    );
    build(draft);
    return draft;
  });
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
