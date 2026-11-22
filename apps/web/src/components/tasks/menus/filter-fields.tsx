import type { TaskField, TaskFilter } from "@avazal/schema/tasks/tasks";
import {
  DropdownMenuSub,
  DropdownMenuSubTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { FieldIcon } from "@/components/tasks/cells/field-icon";
import { FilterValues } from "@/components/tasks/menus/filter-values";
import { useTasks } from "@/components/tasks/tasks-context";
import { FIELD_ICON } from "@/components/tasks/tool-class";

export const isFilterable = (field: TaskField) =>
  field.role !== "title" && field.role !== "done";

export function FilterFields({
  onPick,
}: {
  readonly onPick: (filter: TaskFilter) => void;
}) {
  const { source } = useTasks();
  return source.fields.filter(isFilterable).map((field) => (
    <DropdownMenuSub key={field.id}>
      <DropdownMenuSubTrigger>
        <span className={FIELD_ICON}>
          <FieldIcon field={field} />
        </span>
        {field.name}
      </DropdownMenuSubTrigger>
      <FilterValues field={field} onPick={onPick} />
    </DropdownMenuSub>
  ));
}
