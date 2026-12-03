import type {
  AgentChoice,
  AgentHandoffMode,
} from "@avazal/schema/tasks/agent-claim";
import { useState } from "react";

export function useHandoffInstructions(
  saved: string | undefined,
  choice: AgentChoice | null,
  mode: AgentHandoffMode
) {
  const [edited, setEdited] = useState<string | null>();
  const agent =
    choice === null || mode === "assign" ? null : choice.profile.name;
  const value = edited === undefined ? (saved ?? null) : edited;
  return {
    agent,
    value,
    change: setEdited,
    reset: () => setEdited(undefined),
    sent: agent === null ? undefined : value?.trim() || undefined,
  };
}
