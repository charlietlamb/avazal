import type { Task } from "@avazal/schema/tasks/tasks";
import { PanelGlyph } from "@avazal/ui/components/table-toolbar/sheet-icons";
import { TaskMenuItem } from "@/components/tasks/menus/task-menu-item";
import { useTasks } from "@/components/tasks/tasks-context";

export function OpenItem({ task }: { readonly task: Task }) {
  const { open } = useTasks("open");
  return (
    <TaskMenuItem icon={<PanelGlyph />} keys="↵" onClick={() => open(task.id)}>
      Open item
    </TaskMenuItem>
  );
}
