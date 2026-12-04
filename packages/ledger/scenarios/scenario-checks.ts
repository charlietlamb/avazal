import { isDeepStrictEqual } from "node:util";
import type { Effect } from "effect";
import type { Scenario, ScenarioStep } from "./corpus/scenario";
import type { LinkerResult } from "./linker/linker-contract";
import type { Accepted, makeTriggerProbe } from "./scenario-trigger";

type Expected = Extract<ScenarioStep, { kind: "checkpoint" }>["expect"];
type TriggerProbe = Effect.Effect.Success<ReturnType<typeof makeTriggerProbe>>;

export const compare = (
  check: string,
  expected: unknown,
  actual: unknown,
  pass = isDeepStrictEqual(expected, actual)
) => ({ check, expected, actual, pass });

export const checkSignals = (
  expect: Expected,
  trigger: TriggerProbe,
  people: ReadonlyMap<string, string>,
  _members: Scenario["members"],
  _accepted: readonly Accepted[],
  _linker: LinkerResult
) => [
  ...(expect.fired === undefined
    ? []
    : [compare("triggers.fires", expect.fired, [...trigger.fired])]),
  ...(expect.closeAsks ?? []).map((expected) => {
    const actual = trigger.closeAsks.find(
      ({ delivery, workSubject }) =>
        delivery === expected.delivery && workSubject === expected.workSubject
    );
    return compare("work.closeAsks", expected, actual ?? null);
  }),
  ...(expect.identities ?? []).map(({ actorKey, personId }) =>
    compare(`identity:${actorKey}`, personId, people.get(actorKey) ?? null)
  ),
];
