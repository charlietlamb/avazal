import { Effect } from "effect";
import type { Roots, Scenario } from "../catalogue/scenario";
import { type Org, syntheticOrg } from "./synthetic-org";

export const run = <R = never>(
  scenario: Scenario,
  org: Org,
  between: (roots: Roots) => Effect.Effect<unknown, never, R> = () =>
    Effect.void
) =>
  Effect.gen(function* () {
    const roots = yield* scenario.story(org);
    yield* org.transport.settle;
    yield* between(roots);
    if (scenario.after !== undefined) {
      yield* scenario.after(org, roots);
      yield* org.transport.settle;
    }
    return roots;
  });

export const play = (scenario: Scenario, name: string) =>
  Effect.gen(function* () {
    const org = yield* syntheticOrg(name, scenario.org);
    return { org, roots: yield* run(scenario, org) };
  });
