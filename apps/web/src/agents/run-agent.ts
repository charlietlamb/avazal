import type { AgentIdentity } from "@avazal/schema/agents/identity";
import type { RunView } from "@avazal/schema/agents/runs/run";

const identityMatches = (fronts: AgentIdentity["fronts"], run: RunView) => {
  switch (fronts._tag) {
    case "Connection":
      return run.connectionId === fronts.connectionId;
    case "Harness":
      return run.harness === fronts.harness;
    case "Keys":
      return false;
    default:
      return fronts satisfies never;
  }
};

export const runsByAgent = (
  runs: readonly RunView[],
  agent: string | null,
  identities: readonly AgentIdentity[]
) => {
  if (agent === null) {
    return runs;
  }
  if (agent.startsWith("identity:")) {
    const identity = identities.find(({ id }) => id === agent.slice(9));
    return identity === undefined
      ? []
      : runs.filter((run) => identityMatches(identity.fronts, run));
  }
  return runs.filter(
    ({ connectionId, captain }) =>
      connectionId !== null &&
      (agent === `harness:${connectionId}` ||
        (captain?.id !== undefined &&
          agent === `captain:${connectionId}:${captain.id}`))
  );
};
