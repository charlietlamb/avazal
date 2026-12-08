import { expect, test } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Cause, Effect, Exit } from "effect";
import { InboxStore } from "../../../src/inbox/inbox-store";
import { blockedBy } from "../catalogue/blocked";
import { catalogue } from "../catalogue/catalogue";
import { customerFollowUpOrder } from "../catalogue/customer-promises";
import type { Scenario } from "../catalogue/scenario";
import { asPerson } from "../harness/actors";
import { askOf } from "../harness/inbox-view";
import { play } from "../harness/play";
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

it.live(scenarioLayer, TIMEOUT_MS)("customer follow-up ranking", (test) => {
  test.effect("keeps actionable work first across cursor pages", () =>
    Effect.gen(function* () {
      const { org, roots } = yield* play(
        customerFollowUpOrder,
        "follow_up_order"
      );
      yield* Effect.gen(function* () {
        const store = yield* InboxStore;
        const first = yield* store.list({ group: "needsYou", limit: 1 });
        expect(first.items.map(({ ask }) => ask)).toEqual([
          askOf(org, "charlie", roots.ask as string),
        ]);
        expect(first.nextCursor).not.toBeNull();
        const second = yield* store.list({
          group: "needsYou",
          limit: 1,
          cursor: first.nextCursor ?? "",
        });
        expect(second.items.map(({ ask }) => ask)).toEqual([
          askOf(org, "charlie", roots.review as string),
        ]);
        expect(second.nextCursor).toBeNull();
      }).pipe(asPerson(org.id, "charlie"));
    })
  );
});
