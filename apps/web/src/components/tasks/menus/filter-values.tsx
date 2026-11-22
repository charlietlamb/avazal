import type { TaskField, TaskFilter } from "@avazal/schema/tasks/tasks";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSubContent,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { ValueItems } from "@/components/tasks/menus/value-items";
import { useTasks } from "@/components/tasks/tasks-context";
import {
  boundChoices,
  hasValues,
  valueOptions,
} from "@/tasks/filters/filter-choices";

export function FilterValues({
  field,
  onPick,
}: {
  readonly field: TaskField;
  readonly onPick: (filter: TaskFilter) => void;
}) {
  const { nameOf, source, today } = useTasks();
  const bounds = boundChoices(field, today);
  const values = hasValues(field) ? valueOptions(field, source, nameOf) : [];
  return (
    <DropdownMenuSubContent className="max-h-80 min-w-48 overflow-y-auto">
      <ValueItems field={field} onPick={onPick} options={values} />
      {values.length > 0 && bounds.length > 0 ? (
        <DropdownMenuSeparator />
      ) : null}
      {bounds.map((choice) => (
        <DropdownMenuItem
          key={choice.op._tag}
          onClick={() => onPick({ fieldId: field.id, op: choice.op })}
        >
          {choice.label}
        </DropdownMenuItem>
      ))}
    </DropdownMenuSubContent>
  );
}
