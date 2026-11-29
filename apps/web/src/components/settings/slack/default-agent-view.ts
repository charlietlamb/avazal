import type { DefaultAgent } from "@avazal/schema/chat/messages/saved";
import type { AgentOption } from "@/agents/composer/agent-choices";

export type DefaultAgentView =
  | { readonly _tag: "Ask"; readonly label: string }
  | { readonly _tag: "Avazal"; readonly label: string }
  | {
      readonly _tag: "Agent";
      readonly label: string;
      readonly option: AgentOption;
    }
  | { readonly _tag: "Missing"; readonly label: string };

export const defaultAgentView = (
  value: DefaultAgent | null,
  options: readonly AgentOption[]
): DefaultAgentView => {
  if (value === null) {
    return { _tag: "Ask", label: "Ask me" };
  }
  if (value === "avazal") {
    return { _tag: "Avazal", label: "Avazal" };
  }
  const option = options.find(({ id }) => id === value.connectionId);
  return option === undefined
    ? { _tag: "Missing", label: "Agent unavailable" }
    : { _tag: "Agent", label: option.name, option };
};
