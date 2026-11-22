import type { FilterOp, TaskField } from "@avazal/schema/tasks/tasks";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { useTasks } from "@/components/tasks/tasks-context";
import { MENU_COUNT } from "@/components/tasks/tool-class";
import { PART } from "@/components/tasks/views/chips/chip-part";
import { valueOptions } from "@/tasks/filters/filter-choices";
import { toggleValue } from "@/tasks/filters/filter-parts";

export function ChipValues({
  field,
  label,
  onChange,
  op,
  values,
}: {
  readonly field: TaskField;
  readonly label: string | null;
  readonly onChange: (op: FilterOp) => void;
  readonly op: FilterOp;
  readonly values: readonly string[];
}) {
  const { nameOf, source } = useTasks();
  return (
    <DropdownMenu defaultOpen={values.length === 0} modal={false}>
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
        {valueOptions(field, source, nameOf).map((option) => (
          <DropdownMenuCheckboxItem
            checked={values.includes(option.id)}
            closeOnClick={false}
            key={option.id}
            onCheckedChange={() => onChange(toggleValue(op, option.id))}
          >
            <span className="min-w-0 truncate">{option.label}</span>
            {option.count === undefined ? null : (
              <span className={cn(MENU_COUNT, "mr-1")}>{option.count}</span>
            )}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
