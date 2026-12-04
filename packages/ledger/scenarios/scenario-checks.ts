import { isDeepStrictEqual } from "node:util";
import type { Effect } from "effect";
import type { ScenarioStep } from "./corpus/scenario";
import type { makeTriggerProbe } from "./scenario-trigger";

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
  people: ReadonlyMap<string, string>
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
