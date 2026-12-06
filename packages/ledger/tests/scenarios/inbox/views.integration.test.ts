import { expect, test } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Cause, Effect, Exit } from "effect";
import { blockedBy } from "../catalogue/blocked";
import { catalogue } from "../catalogue/catalogue";
import type { Scenario } from "../catalogue/scenario";
import {
  judgeOffLayer,
  type ScenarioServices,
  scenarioLayer,
} from "../harness/scenario-layer";
import { seen } from "../harness/seen";

const TIMEOUT_MS = 60_000;

const failedExpectation = (exit: Exit.Exit<unknown, unknown>) =>
  Exit.isFailure(exit) && String(Cause.squash(exit.cause)).includes("expect(");

const stillBlocked = (scenario: Scenario, name: string) =>
  Effect.map(Effect.exit(seen(scenario, name)), (exit) =>
    expect(failedExpectation(exit)).toBe(true)
  );

test("every blocked marker names a catalogue scenario", () => {
  const names = new Set(catalogue.map((scenario) => scenario.name));
  expect(Object.keys(blockedBy).filter((name) => !names.has(name))).toEqual([]);
});

const register =
  (judged: boolean) =>
  (test: {
    readonly effect: (
      name: string,
      body: () => Effect.Effect<unknown, unknown, ScenarioServices>
    ) => void;
  }) => {
    for (const [index, scenario] of catalogue.entries()) {
      if ((scenario.judge === "off") === judged) {
        continue;
      }
      const name = `${judged ? "v" : "off"}${index}`;
      const bug = blockedBy[scenario.name];
      if (bug === undefined) {
        test.effect(scenario.name, () => seen(scenario, name));
      } else {
        test.effect(`${scenario.name} (blocked: ${bug})`, () =>
          stillBlocked(scenario, name)
        );
      }
    }
  };

it.live(scenarioLayer, TIMEOUT_MS)("what each person sees", register(true));

it.live(judgeOffLayer, TIMEOUT_MS)("with the judge off", register(false));
