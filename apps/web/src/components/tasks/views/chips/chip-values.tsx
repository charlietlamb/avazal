import type { FilterOp, TaskField } from "@avazal/schema/tasks/tasks";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { ValueItems } from "@/components/tasks/menus/value-items";
import { useTasks } from "@/components/tasks/tasks-context";
import { PART } from "@/components/tasks/views/chips/chip-part";
import { valueOptions } from "@/tasks/filters/filter-choices";

export function ChipValues({
  field,
  label,
  onChange,
}: {
  readonly field: TaskField;
  readonly label: string | null;
  readonly onChange: (op: FilterOp) => void;
}) {
  const { nameOf, source } = useTasks();
  return (
    <DropdownMenu defaultOpen={label === null} modal={false}>
      <DropdownMenuTrigger
        aria-label={`${field.name} values, ${label ?? "none"}`}
        className={cn(
          PART,
          "max-w-56 px-2 font-medium",
          label === null ? "text-ink-faint" : "text-ink"
        )}
      >
        <span className="truncate">{label ?? "Pick…"}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="max-h-80 w-52 overflow-y-auto"
      >
        <ValueItems
          field={field}
          onPick={(filter) => onChange(filter.op)}
          options={valueOptions(field, source, nameOf)}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
