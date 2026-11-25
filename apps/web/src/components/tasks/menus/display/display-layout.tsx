import { Pill } from "@avazal/ui/components/pill/pill";
import { DisplayRow } from "@/components/tasks/menus/display/display-row";
import { useTasks } from "@/components/tasks/tasks-context";
import {
  setTodoLayout,
  type TodoLayout,
  useTodoLayout,
} from "@/tasks/views/todo-layout";

const LAYOUTS: readonly { id: TodoLayout; label: string }[] = [
  { id: "list", label: "List" },
  { id: "table", label: "Table" },
  { id: "board", label: "Board" },
];

export function DisplayLayout() {
  const { source, tab } = useTasks("source", "tab");
  const fileId = source.ref.fileId;
  const layout = useTodoLayout(fileId, tab);
  return (
    <DisplayRow label="Layout">
      {LAYOUTS.map((entry) => (
        <Pill
          className="h-6 px-2"
          key={entry.id}
          on={layout === entry.id}
          onClick={() => setTodoLayout(fileId, entry.id, tab.id)}
          variant="toggle"
        >
          {entry.label}
        </Pill>
      ))}
    </DisplayRow>
  );
}
