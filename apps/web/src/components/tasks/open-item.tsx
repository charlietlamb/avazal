import type { Task } from "@avazal/schema/tasks/tasks";
import { PanelGlyph } from "@/components/tasks/sheet-icons";
import { TaskMenuItem } from "@/components/tasks/task-menu-item";
import { useTasks } from "@/components/tasks/tasks-context";

export function OpenItem({ task }: { readonly task: Task }) {
  const { open } = useTasks();
  return (
    <TaskMenuItem icon={<PanelGlyph />} keys="↵" onClick={() => open(task.id)}>
      Open item
    </TaskMenuItem>
  );
}
