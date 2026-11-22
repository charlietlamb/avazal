import { fieldWithRole, type Task } from "@avazal/schema/tasks/tasks";
import { MoreGlyph } from "@avazal/ui/components/table-toolbar/sheet-icons";
import { cn } from "@avazal/ui/lib/utils";
import { memo, useState } from "react";
import {
  TASK_MENU_TRIGGER,
  TaskMenu,
} from "@/components/tasks/menus/task-menu";
import { OpenItem } from "@/components/tasks/pane/open-item";
import { useTasks, useTasksSelect } from "@/components/tasks/tasks-context";

export const RowActions = memo(function RowActions({
  selected,
  task,
}: {
  readonly selected: boolean;
  readonly task: Task;
}) {
  const [armed, setArmed] = useState(false);
  const className = cn(
    "size-6 group-hover/row:visible data-popup-open:visible",
    selected ? "visible" : "invisible"
  );
  if (!armed) {
    return (
      <button
        aria-label="Item actions"
        className={cn(TASK_MENU_TRIGGER, className)}
        data-design="todo-actions"
        onClick={() => setArmed(true)}
        type="button"
      >
        <MoreGlyph />
      </button>
    );
  }
  return <ArmedActions className={className} task={task} />;
});

function ArmedActions({
  className,
  task,
}: {
  readonly className: string;
  readonly task: Task;
}) {
  const { setEditing } = useTasks("setEditing");
  const title = useTasksSelect(({ source }) =>
    fieldWithRole(source.fields, "title")
  );
  return (
    <TaskMenu
      className={className}
      defaultOpen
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
