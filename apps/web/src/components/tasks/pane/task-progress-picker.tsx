import type { Task } from "@avazal/schema/tasks/tasks";
import {
  progressValue,
  TODO_PROGRESS_FIELD,
} from "@avazal/schema/tasks/todo-progress";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { TodoStatusIcon } from "@avazal/ui/components/todo-status/todo-status-icon";
import { PANE_CHIP_LOOK } from "@/components/tasks/cells/cell-look";
import { useTasks } from "@/components/tasks/tasks-context";
import { TASK_PROGRESS_OPTIONS } from "@/tasks/task-progress";

const OPTIONS = ["open", "in_progress", "blocked"] as const;

export function TaskProgressPicker({ task }: { readonly task: Task }) {
  const { save } = useTasks("save");
  const current = task.progress ?? "open";
  const { group, label } = TASK_PROGRESS_OPTIONS[current];
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label={`Status: ${label}`}
        className={PANE_CHIP_LOOK.lane}
        data-design="todo-progress-picker"
      >
        <TodoStatusIcon status={group} />
        {label}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-44">
        {OPTIONS.map((id) => {
          const option = TASK_PROGRESS_OPTIONS[id];
          return (
            <DropdownMenuCheckboxItem
              checked={id === current}
              closeOnClick
              key={id}
              onCheckedChange={() => {
                if (id !== current) {
                  save(
                    task.id,
                    TODO_PROGRESS_FIELD,
                    progressValue(id === "open" ? undefined : id)
                  );
                }
              }}
            >
              <TodoStatusIcon status={option.group} />
              {option.label}
            </DropdownMenuCheckboxItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
