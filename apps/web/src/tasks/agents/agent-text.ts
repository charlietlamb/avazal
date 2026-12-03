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
