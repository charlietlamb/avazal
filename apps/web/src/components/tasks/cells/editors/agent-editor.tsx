import { AgentHandoff } from "@/components/tasks/agents/agent-handoff";
import type { EditorProps } from "@/components/tasks/cells/editors/editor-props";

export function AgentEditor({ view, ...props }: EditorProps) {
  return <AgentHandoff {...props}>{view}</AgentHandoff>;
}
