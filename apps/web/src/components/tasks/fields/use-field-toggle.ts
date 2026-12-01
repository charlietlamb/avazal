import type { TaskField } from "@avazal/schema/tasks/tasks";
import { useTasks } from "@/components/tasks/tasks-context";
import { isTodoField } from "@/tasks/fields/todo-fields";
import { toggleHidden } from "@/tasks/views/view-edits";

export function useFieldToggle() {
  const { edit, saveField, tab } = useTasks("edit", "saveField", "tab");
  return (field: TaskField, visible: boolean) =>
    isTodoField(field)
      ? saveField({ field, patch: {}, views: [{ viewId: tab.id, visible }] })
      : edit(toggleHidden(field.id));
}
