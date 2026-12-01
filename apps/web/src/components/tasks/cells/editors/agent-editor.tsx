import { AgentPickMenu } from "@/components/tasks/agents/agent-pick-menu";
import type { EditorProps } from "@/components/tasks/cells/editors/editor-props";

export function AgentEditor({ view, ...props }: EditorProps) {
  return <AgentPickMenu {...props}>{view}</AgentPickMenu>;
}
