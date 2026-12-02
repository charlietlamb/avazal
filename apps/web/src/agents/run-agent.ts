import type { AgentIdentity } from "@avazal/schema/agents/identity";
import type { RunView } from "@avazal/schema/agents/runs/run";

const frontsRun = ({ fronts }: AgentIdentity, run: RunView) => {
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

const agentKeysOf = (run: RunView, identities: readonly AgentIdentity[]) => [
  ...(run.connectionId === null ? [] : [`harness:${run.connectionId}`]),
  ...(run.connectionId === null || run.captain?.id === undefined
    ? []
    : [`captain:${run.connectionId}:${run.captain.id}`]),
  ...identities
    .filter((identity) => frontsRun(identity, run))
    .map((identity) => `identity:${identity.id}`),
];

export const runsByAgent = (
  runs: readonly RunView[],
  agent: string | null,
  identities: readonly AgentIdentity[]
) =>
  agent === null
    ? runs
    : runs.filter((run) => agentKeysOf(run, identities).includes(agent));
