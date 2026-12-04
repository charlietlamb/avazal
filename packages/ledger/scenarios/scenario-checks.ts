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
  members: Scenario["members"],
  accepted: readonly Accepted[],
  linker: LinkerResult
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
  ...(expect.identities ?? []).map((expected) => {
    const personId = people.get(expected.actorKey) ?? null;
    const name = accepted.find(({ event }) => event.actor === expected.actorKey)
      ?.event.data?.displayName;
    const candidates =
      personId === null && typeof name === "string"
        ? (members ?? [])
            .filter(({ displayName }) => displayName === name)
            .map((member) => member.personId)
            .sort()
        : [];
    return compare(
      `identity:${expected.actorKey}`,
      expected,
      {
        actorKey: expected.actorKey,
        personId,
        candidates,
        linker: linker.identity ?? [],
      },
      personId === expected.personId &&
        isDeepStrictEqual(candidates, [...(expected.candidates ?? [])].sort())
    );
  }),
];
