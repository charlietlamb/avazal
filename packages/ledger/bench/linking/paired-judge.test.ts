import { expect, test } from "bun:test";
import { Effect } from "effect";
import { packGroups } from "../../src/links/link-prompt";
import { makeScenarioCorpus } from "./corpora/synthetic/scenarios";
import { worldOf } from "./corpus";
import { genericScore, packGeneric } from "./generic-prompt";
import { pairedSuite } from "./paired-suite";
import {
  asOfCandidates,
  regressionCandidates,
  sourcesOf,
} from "./regression-candidates";

test("both judge prompts see the same ordered shortlist", async () => {
  const world = worldOf(makeScenarioCorpus("dev"));
  const groups = await Effect.runPromise(
    regressionCandidates(world, { semantic: false })
  );
  expect(groups.length).toBeGreaterThan(0);

  for (const group of groups) {
    const old = packGroups([group], group.candidates.length, {
      context: "rich",
      question: "pairwise",
    });
    const generic = packGeneric(group);
    expect(generic.names).toEqual(old.names);
    expect(generic.names).toHaveLength(group.candidates.length);
    expect(generic.state.g1).toEqual(old.state.g1);
    expect(
      generic.questions.filter(({ type }) => type === "choice")
    ).toHaveLength(group.candidates.length);
  }
});

test("as of each focal, hours since a candidate's merge are never negative", async () => {
  const { world, messages } = pairedSuite("dev");
  const groups = await Effect.runPromise(
    asOfCandidates(world, [...messages, ...sourcesOf(world.inputs)], {
      semantic: false,
    })
  );
  const hours = groups.flatMap((group) =>
    Object.values(
      packGeneric(group).state.eventTiming as Record<
        string,
        { readonly hoursSinceMerge: number | null }
      >
    ).flatMap(({ hoursSinceMerge }) =>
      hoursSinceMerge === null ? [] : [hoursSinceMerge]
    )
  );
  expect(hours.length).toBeGreaterThan(0);
  expect(hours.filter((h) => h < 0)).toEqual([]);
});

test("the none probability limits a confident relation choice", () => {
  const name = "g1_candidate_1";
  const answers = {
    [`${name}_subject`]: 1,
    [`${name}_people`]: 1,
    [`${name}_time`]: 1,
    [`${name}_followUp`]: 1,
    [`${name}_object`]: 1,
    [`${name}_none`]: 0.75,
    [`${name}_relation/discusses`]: 1,
    ...Object.fromEntries(
      ["implements", "child_of", "ships", "touches", "refs", "mentions"].map(
        (rel) => [`${name}_relation/${rel}`, 0]
      )
    ),
  };
  expect(genericScore(answers, name)).toEqual({ rel: "discusses", p: 0.25 });
  expect(genericScore({}, name)).toBeUndefined();
});
