import type { Connection } from "@avazal/schema/agents/connections/connection";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { Clarify } from "@avazal/schema/ambient/triggers/describe";
import type { TriggerAgent } from "@avazal/schema/ambient/triggers/trigger";
import { Array as Arr, Either, Option } from "effect";
import { clarify, normalise } from "./pick-named";

const harnessName = (key: Connection) => HARNESS_INFO[key.harness].name;

const hintOf = ({ access, label }: Connection) =>
  access._tag === "Key" ? access.hint : label;

const choiceOf = (key: Connection) => `${harnessName(key)} ${hintOf(key)}`;

const matches = (word: string) => (key: Connection) =>
  key.id === word ||
  [harnessName(key), key.harness, key.label, choiceOf(key)].some((alias) =>
    normalise(alias).includes(word)
  );

const missingQuestion = (word: string | undefined) => {
  if (word === undefined) {
    return "You haven't connected an agent yet. Connect one, then describe the rule again.";
  }
  return normalise(word) === "avazal"
    ? "Avazal can't run triggers yet. Which agent should run it?"
    : `You haven't connected an agent called "${word}". Which agent should run it?`;
};

const connected = ({ id, targets }: Connection): TriggerAgent => ({
  _tag: "Connected",
  connectionId: id,
  targetId: targets.length === 1 ? (targets[0]?.id ?? null) : null,
});

export const resolveAgent = (
  word: string | undefined,
  keys: readonly Connection[]
): Either.Either<TriggerAgent, Clarify> => {
  const usable = keys.filter(({ status }) => status === "ok");
  const found =
    word === undefined
      ? usable.slice(0, 1)
      : usable.filter(matches(normalise(word)));
  const [only, second] = found;
  if (only === undefined) {
    return Either.left(clarify(missingQuestion(word), usable.map(choiceOf)));
  }
  return second === undefined
    ? Either.right(connected(only))
    : Either.left(
        clarify(
          `Which ${word ?? "agent"} key should run it?`,
          found.map(choiceOf)
        )
      );
};

const wordOf = (key: Connection, keys: readonly Connection[]) =>
  keys.filter(({ harness }) => harness === key.harness).length > 1
    ? choiceOf(key)
    : harnessName(key);

export const agentWord = (
  agent: TriggerAgent,
  keys: readonly Connection[]
): string | undefined =>
  agent._tag === "Avazal"
    ? undefined
    : Option.match(
        Arr.findFirst(keys, ({ id }) => id === agent.connectionId),
        { onNone: () => "agent", onSome: (key) => wordOf(key, keys) }
      );
