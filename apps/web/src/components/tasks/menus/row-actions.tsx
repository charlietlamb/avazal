import { fieldWithRole, type Task } from "@avazal/schema/tasks/tasks";
import { cn } from "@avazal/ui/lib/utils";
import { memo } from "react";
import { TaskMenu } from "@/components/tasks/menus/task-menu";
import { useRowMenu } from "@/components/tasks/menus/use-row-menu";
import { OpenItem } from "@/components/tasks/pane/open-item";
import { useTasks, useTasksSelect } from "@/components/tasks/tasks-context";

export const RowActions = memo(function RowActions({
  selected,
  task,
}: {
  readonly selected: boolean;
  readonly task: Task;
}) {
  const menu = useRowMenu();
  const { setEditing } = useTasks("setEditing");
  const title = useTasksSelect(({ source }) =>
    fieldWithRole(source.fields, "title")
  );
  return (
    <TaskMenu
      {...menu}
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
});
