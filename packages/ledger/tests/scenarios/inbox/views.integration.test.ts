import { it } from "@avazal/testing/effect-test";
import { catalogue } from "../catalogue/catalogue";
import { judgeOffLayer, scenarioLayer } from "../harness/scenario-layer";
import { seen } from "../harness/seen";

const TIMEOUT_MS = 60_000;

it.live(
  scenarioLayer,
  TIMEOUT_MS
)("what each person sees", (test) => {
  for (const [index, scenario] of catalogue.entries()) {
    if (scenario.judge !== "off") {
      test.effect(scenario.name, () => seen(scenario, `v${index}`));
    }
  }
});

it.live(
  judgeOffLayer,
  TIMEOUT_MS
)("with the judge off", (test) => {
  for (const [index, scenario] of catalogue.entries()) {
    if (scenario.judge === "off") {
      test.effect(scenario.name, () => seen(scenario, `off${index}`));
    }
  }
});
