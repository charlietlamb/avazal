import type { TaskField, TaskFilter } from "@avazal/schema/tasks/tasks";
import {
  DropdownMenuItem,
  DropdownMenuSubContent,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { useTasks } from "@/components/tasks/tasks-context";
import { MENU_COUNT } from "@/components/tasks/tool-class";
import { filterChoices } from "@/tasks/filters/filter-choices";

export function FilterValues({
  field,
  onPick,
}: {
  readonly field: TaskField;
  readonly onPick: (filter: TaskFilter) => void;
}) {
  const { nameOf, source, today } = useTasks();
  return (
    <DropdownMenuSubContent className="max-h-80 min-w-44 overflow-y-auto">
      {filterChoices(field, source, today, nameOf).map((choice) => (
        <DropdownMenuItem
          key={JSON.stringify(choice.op)}
          onClick={() => onPick({ fieldId: field.id, op: choice.op })}
        >
          {choice.label}
          {choice.count === undefined ? null : (
            <span className={MENU_COUNT}>{choice.count}</span>
          )}
        </DropdownMenuItem>
      ))}
    </DropdownMenuSubContent>
  );
}
