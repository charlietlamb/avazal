import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import type { AgentClaim } from "@avazal/schema/tasks/agent-claim";

const PR_LABEL = /^#\d+/;

export const harnessName = (harness: HarnessId | null) =>
  harness === null ? null : HARNESS_INFO[harness].name;

export const roleOf = ({ agent }: AgentClaim) => {
  switch (agent._tag) {
    case "Captain":
      return "Captain";
    case "Identity":
      return "Identity";
    case "Harness":
      return null;
    default:
      return agent satisfies never;
  }
};

export const prLabel = ({ links }: AgentClaim) =>
  links.find((link) => PR_LABEL.test(link.label))?.label ?? "PR open";

export const claimLine = ({ linkedFrom, profile, via }: AgentClaim) => {
  const person = via?.name ?? null;
  switch (linkedFrom) {
    case "run":
      return person === null
        ? "Linked from run"
        : `via ${person} · linked from run`;
    case "mcp":
    case "api": {
      const set = `Set by ${profile.name} via ${linkedFrom === "mcp" ? "MCP" : "API"}`;
      return person === null ? set : `${set} · for ${person}`;
    }
    case "slack_thread":
      return person === null ? "Slack thread" : `via ${person} · Slack thread`;
    case "slack_cell":
      return person === null ? "Set in Slack" : `Set in Slack by ${person}`;
    case "manual":
      return person === null ? "Picked by hand" : `Picked by ${person}`;
    default:
      return linkedFrom satisfies never;
  }
};

export const historyLabel = (count: number) =>
  `History · ${count} ${count === 1 ? "agent" : "agents"}`;
