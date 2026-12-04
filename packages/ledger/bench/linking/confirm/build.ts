import { syntheticCorpus } from "../corpora/synthetic/corpus";
import { makeRegressionCorpus } from "../corpora/synthetic/regression";
import { makeScenarioCorpus } from "../corpora/synthetic/scenarios";
import type { Corpus } from "../corpus";
import { addRefs } from "./refs";

export const GENERATOR_VERSION = "confirm-v1";

const order = (a: string, b: string) => Number(a > b) - Number(a < b);

export const buildConfirm = (): Corpus => {
  const templated = syntheticCorpus({
    splits: ["confirm"],
    name: "confirm",
    extend: addRefs,
  });
  const parts = [
    templated,
    makeScenarioCorpus("holdout"),
    makeRegressionCorpus("holdout"),
  ];
  return {
    name: "confirm",
    actors: templated.actors,
    people: templated.people,
    events: parts
      .flatMap(({ events }) => events)
      .sort(
        (a, b) =>
          order(a.input.occurredAt, b.input.occurredAt) ||
          order(a.input.idempotencyKey, b.input.idempotencyKey)
      ),
    links: parts.flatMap(({ links }) => links),
    shared: parts.flatMap(({ shared }) => shared),
    workItems: parts.flatMap(({ workItems }) => workItems),
  };
};
