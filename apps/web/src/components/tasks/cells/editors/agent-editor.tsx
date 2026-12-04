import { AgentHandoff } from "@/components/tasks/agents/agent-handoff";
import type { EditorProps } from "@/components/tasks/cells/editors/editor-props";
import { useTasksSelect } from "@/components/tasks/tasks-context";

export function AgentEditor({ view, ...props }: EditorProps) {
  const starting = useTasksSelect(
    (state) =>
      props.cell !== undefined && state.pendingAgentStarts.includes(props.cell)
  );
  return (
    <AgentHandoff {...props} starting={starting}>
      {view}
    </AgentHandoff>
  );
}
