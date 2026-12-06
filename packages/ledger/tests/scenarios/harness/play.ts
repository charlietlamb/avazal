import { Effect } from "effect";
import type { Scenario } from "../catalogue/scenario";
import { settle } from "./settle";
import { syntheticOrg } from "./synthetic-org";

export const play = (scenario: Scenario, name: string) =>
  Effect.gen(function* () {
    const org = yield* syntheticOrg(name, scenario.org);
    const roots = yield* scenario.story(org);
    yield* settle(org);
    if (scenario.after !== undefined) {
      yield* scenario.after(org, roots);
      yield* settle(org);
    }
    return { org, roots };
  });
