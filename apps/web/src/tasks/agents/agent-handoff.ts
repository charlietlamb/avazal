import type {
  AgentChoice,
  AgentHandoffMode,
} from "@avazal/schema/tasks/agent-claim";

export const HANDOFF_LABELS = {
  assign: "Assign agent",
  inform: "Assign & inform",
  start: "Assign & start",
} satisfies Record<AgentHandoffMode, string>;

export const availableModes = (choice: AgentChoice | null) =>
  choice?.modes ?? (["assign"] as const);

export const preferredMode = (choice: AgentChoice | null) =>
  choice?.modes?.includes("inform") ? "inform" : "assign";

export const handoffHint = (
  choice: AgentChoice | null,
  mode: AgentHandoffMode
) => {
  switch (mode) {
    case "assign":
      if (choice === null) {
        return "Choose an agent, or clear the current assignment.";
      }
      return availableModes(choice).length === 1
        ? "This agent only supports assignment."
        : "No context is sent and no run starts.";
    case "inform":
      return `${choice?.profile.name ?? "The agent"} sees this next session. No run starts.`;
    case "start":
      return "Starts work now · 1 run";
    default:
      return mode satisfies never;
  }
};
