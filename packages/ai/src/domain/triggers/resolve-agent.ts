import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { CredentialView } from "@avazal/schema/agents/runs/credentials-api";
import type { Clarify } from "@avazal/schema/ambient/triggers/describe";
import type { TriggerAgent } from "@avazal/schema/ambient/triggers/trigger";
import { Array as Arr, Either, Option } from "effect";
import { clarify, normalise } from "./pick-named";

const AVAZAL = "avazal";

const harnessName = (key: CredentialView) => HARNESS_INFO[key.harness].name;

const choiceOf = (key: CredentialView) => `${harnessName(key)} ${key.hint}`;

const matches = (word: string) => (key: CredentialView) =>
  [harnessName(key), key.harness, key.label, choiceOf(key)].some((alias) =>
    normalise(alias).includes(word)
  );

const connected = ({ id, targets }: CredentialView): TriggerAgent => ({
  _tag: "Connected",
  credentialId: id,
  targetId: targets.length === 1 ? (targets[0]?.id ?? null) : null,
});

export const resolveAgent = (
  word: string | undefined,
  keys: readonly CredentialView[]
): Either.Either<TriggerAgent, Clarify> => {
  const wanted = word === undefined ? AVAZAL : normalise(word);
  if (wanted === AVAZAL) {
    return Either.right({ _tag: "Avazal" });
  }
  const usable = keys.filter(({ status }) => status === "ok");
  const found = usable.filter(matches(wanted));
  const [only, second] = found;
  if (only === undefined) {
    return Either.left(
      clarify(
        `You haven't connected an agent called "${word}". Which agent should run it?`,
        ["Avazal", ...usable.map(choiceOf)]
      )
    );
  }
  return second === undefined
    ? Either.right(connected(only))
    : Either.left(
        clarify(`Which ${word} key should run it?`, found.map(choiceOf))
      );
};

const wordOf = (key: CredentialView, keys: readonly CredentialView[]) =>
  keys.filter(({ harness }) => harness === key.harness).length > 1
    ? choiceOf(key)
    : harnessName(key);

export const agentWord = (
  agent: TriggerAgent,
  keys: readonly CredentialView[]
): string | undefined =>
  agent._tag === "Avazal"
    ? undefined
    : Option.match(
        Arr.findFirst(keys, ({ id }) => id === agent.credentialId),
        { onNone: () => "agent", onSome: (key) => wordOf(key, keys) }
      );
