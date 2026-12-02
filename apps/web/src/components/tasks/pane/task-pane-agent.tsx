import type { Task, TaskField } from "@avazal/schema/tasks/tasks";
import { FOCUS_RING_INSET } from "@avazal/ui/lib/keyboard/focus";
import { AgentCard } from "@/components/tasks/agents/agent-card";
import { AvazalMark } from "@/components/tasks/fields/avazal-mark";
import { TaskPaneAgentPick } from "@/components/tasks/pane/task-pane-agent-pick";
import { claimOf } from "@/tasks/agents/agent-claim";

const PICK = `flex h-7 items-center gap-1.5 rounded-control bg-alpha-4 px-2 text-ink-muted text-label leading-4.5 outline-none hover:bg-alpha-8 hover:text-ink focus-visible:bg-alpha-8 data-popup-open:bg-alpha-8 ${FOCUS_RING_INSET}`;

const CHANGE = `h-6 rounded-sm px-1.5 text-ink-muted text-xs outline-none hover:bg-alpha-4 hover:text-ink data-popup-open:bg-alpha-4 ${FOCUS_RING_INSET}`;

export function TaskPaneAgent({
  field,
  task,
}: {
  readonly field: TaskField;
  readonly task: Task;
}) {
  const claim = claimOf(task.values[field.id]);
  const pick = (lane: string, label: string) =>
    field.editable ? (
      <TaskPaneAgentPick field={field} lane={lane} task={task}>
        {label}
      </TaskPaneAgentPick>
    ) : null;
  return (
    <section
      aria-label={field.name}
      className="flex flex-col gap-1.5 pt-2"
      data-design="todo-pane-field"
    >
      <div className="flex h-6 items-center gap-1.5">
        <h3 className="font-medium text-ink-faint text-xs leading-4">
          {field.name}
        </h3>
        <AvazalMark field={field} />
        <span className="ml-auto">
          {claim === null ? null : pick(CHANGE, "Change")}
        </span>
      </div>
      {claim === null ? (
        <div className="flex">{pick(PICK, "Pick an agent")}</div>
      ) : (
        <AgentCard claim={claim} />
      )}
    </section>
  );
}
