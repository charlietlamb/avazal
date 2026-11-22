import type { FilterOp, TaskField } from "@avazal/schema/tasks/tasks";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { useTasks } from "@/components/tasks/tasks-context";
import { PART } from "@/components/tasks/views/chips/chip-part";
import {
  OPERATOR_LABEL,
  operatorsFor,
  withOperator,
} from "@/tasks/filters/filter-parts";

export function ChipOperator({
  field,
  onChange,
  op,
}: {
  readonly field: TaskField;
  readonly onChange: (op: FilterOp) => void;
  readonly op: FilterOp;
}) {
  const { today } = useTasks();
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label={`${field.name} operator, ${OPERATOR_LABEL[op._tag]}`}
        className={cn(PART, "text-ink-faint")}
      >
        {OPERATOR_LABEL[op._tag]}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-40">
        {operatorsFor(field).map((tag) => (
          <DropdownMenuCheckboxItem
            checked={tag === op._tag}
            key={tag}
            onCheckedChange={() => onChange(withOperator(op, tag, today))}
          >
            {OPERATOR_LABEL[tag]}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
