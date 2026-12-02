import type { Task, TaskField } from "@avazal/schema/tasks/tasks";
import { EMPTY_VALUE } from "@avazal/schema/tasks/tasks";
import type { ReactNode } from "react";
import { AgentHandoff } from "@/components/tasks/agents/agent-handoff";
import { useTasks } from "@/components/tasks/tasks-context";

export function TaskPaneAgentPick({
  children,
  field,
  lane,
  task,
}: {
  readonly children: ReactNode;
  readonly field: TaskField;
  readonly lane: string;
  readonly task: Task;
}) {
  const { pickAgent } = useTasks("pickAgent");
  return (
    <AgentHandoff
      design="todo-pane-agent-pick"
      lane={lane}
      save={(value) => pickAgent(task.id, field.id, value)}
      value={task.values[field.id] ?? EMPTY_VALUE}
    >
      {children}
    </AgentHandoff>
  );
}
