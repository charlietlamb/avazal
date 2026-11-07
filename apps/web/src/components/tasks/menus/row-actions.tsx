import { fieldWithRole, type Task } from "@avazal/schema/tasks/tasks";
import { cn } from "@avazal/ui/lib/utils";
import { TaskMenu } from "@/components/tasks/menus/task-menu";
import { OpenItem } from "@/components/tasks/pane/open-item";
import { useTasks } from "@/components/tasks/tasks-context";

export function RowActions({
  selected,
  task,
}: {
  readonly selected: boolean;
  readonly task: Task;
}) {
  const { setEditing, source } = useTasks();
  const title = fieldWithRole(source.fields, "title");
  return (
    <TaskMenu
      className={cn(
        "size-6 group-hover/row:visible data-popup-open:visible",
        selected ? "visible" : "invisible"
      )}
      onRename={() =>
        title === undefined
          ? undefined
          : setEditing({ itemId: task.id, fieldId: title.id })
      }
      task={task}
    >
      <OpenItem task={task} />
    </TaskMenu>
  );
}
