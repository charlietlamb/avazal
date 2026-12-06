import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { catalogue } from "../catalogue/catalogue";
import { play } from "../harness/play";
import { eventsOf, failedDeliveries } from "../harness/reads";
import { scenarioLayer } from "../harness/scenario-layer";

it.live(scenarioLayer)("scenario catalogue", (test) => {
  for (const [index, scenario] of catalogue.entries()) {
    test.effect(`${scenario.name}: its events land`, () =>
      Effect.gen(function* () {
        const { org, roots } = yield* play(scenario, `c${index}`);
        expect(yield* failedDeliveries(org)).toEqual([]);
        const subjects = new Set((yield* eventsOf(org)).map((e) => e.subject));
        expect(
          Object.values(roots).filter((root) => !subjects.has(root))
        ).toEqual([]);
      })
    );
  }
});
