import type { Task } from "@avazal/schema/tasks/tasks";
import { TaskMenuItem } from "@/components/tasks/menus/task-menu-item";
import { PanelGlyph } from "@/components/tasks/table/sheet-icons";
import { useTasks } from "@/components/tasks/tasks-context";

export function OpenItem({ task }: { readonly task: Task }) {
  const { open } = useTasks();
  return (
    <TaskMenuItem icon={<PanelGlyph />} keys="↵" onClick={() => open(task.id)}>
      Open item
    </TaskMenuItem>
  );
}
