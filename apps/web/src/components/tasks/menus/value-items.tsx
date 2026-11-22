import type {
  FilterOp,
  TaskField,
  TaskFilter,
} from "@avazal/schema/tasks/tasks";
import { DropdownMenuCheckboxItem } from "@avazal/ui/components/overlays/dropdown-menu";
import type { ReactNode } from "react";
import { useTasks } from "@/components/tasks/tasks-context";
import { MENU_COUNT } from "@/components/tasks/tool-class";
import type { ValueOption } from "@/tasks/filters/filter-choices";
import { toggleValue } from "@/tasks/filters/filter-parts";

const NONE: FilterOp = { _tag: "Is", values: [] };

export function ValueItems({
  field,
  lead,
  onPick,
  options,
}: {
  readonly field: TaskField;
  readonly lead?: ReactNode;
  readonly onPick: (filter: TaskFilter) => void;
  readonly options: readonly ValueOption[];
}) {
  const { view } = useTasks();
  const op =
    view.filters.find((filter) => filter.fieldId === field.id)?.op ?? NONE;
  const selected = op._tag === "Is" || op._tag === "IsNot" ? op.values : [];
  return options.map((option) => (
    <DropdownMenuCheckboxItem
      checked={selected.includes(option.id)}
      closeOnClick={false}
      key={option.id}
      onCheckedChange={() =>
        onPick({ fieldId: field.id, op: toggleValue(op, option.id) })
      }
    >
      {lead}
      <span className="min-w-0 flex-1 truncate">{option.label}</span>
      {option.count === undefined ? null : (
        <span className={MENU_COUNT}>{option.count}</span>
      )}
    </DropdownMenuCheckboxItem>
  ));
}
