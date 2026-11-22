import type { CredentialView } from "@avazal/schema/agents/runs/credentials-api";
import type { AgentPick } from "@avazal/schema/agents/runs/run";
import type { TriggerScope } from "@avazal/schema/ambient/triggers/trigger";
import { Option } from "effect";

export type KeyProblem = "unavailable" | "unshared";

export const keyProblem = (
  keys: readonly CredentialView[],
  scope: TriggerScope,
  agent: AgentPick | null
): Option.Option<KeyProblem> => {
  const key = keys.find(({ id }) => id === agent?.credentialId);
  if (key === undefined || key.status !== "ok") {
    return Option.some("unavailable");
  }
  return scope === "team" && !key.shared
    ? Option.some("unshared")
    : Option.none();
};
