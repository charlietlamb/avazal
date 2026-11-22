import type { TaskField, TaskFilter } from "@avazal/schema/tasks/tasks";
import {
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { FieldIcon } from "@/components/tasks/cells/field-icon";
import { FilterValues } from "@/components/tasks/menus/filter-values";
import { FIELD_ICON, MENU_COUNT } from "@/components/tasks/tool-class";
import { operatorsFor } from "@/tasks/filters/filter-parts";

export function FilterField({
  field,
  onPick,
}: {
  readonly field: TaskField;
  readonly onPick: (filter: TaskFilter) => void;
}) {
  const icon = (
    <span className={FIELD_ICON}>
      <FieldIcon field={field} />
    </span>
  );
  if (operatorsFor(field)[0] === "Contains") {
    return (
      <DropdownMenuItem
        onClick={() =>
          onPick({ fieldId: field.id, op: { _tag: "Contains", text: "" } })
        }
      >
        {icon}
        {field.name}
        <span className={MENU_COUNT}>contains</span>
      </DropdownMenuItem>
    );
  }
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        {icon}
        {field.name}
      </DropdownMenuSubTrigger>
      <FilterValues field={field} onPick={onPick} />
    </DropdownMenuSub>
  );
}
