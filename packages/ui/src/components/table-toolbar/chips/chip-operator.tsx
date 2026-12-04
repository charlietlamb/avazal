import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { PART } from "@avazal/ui/lib/styles/table-toolbar/tool-class";
import type { FilterField } from "@avazal/ui/lib/table-toolbar/filter-field";
import type { FilterOp } from "@avazal/ui/lib/table-toolbar/filter-op";
import {
  OPERATOR_LABEL,
  withOperator,
} from "@avazal/ui/lib/table-toolbar/filter-ops";
import { useTableToolbar } from "@avazal/ui/lib/table-toolbar/table-toolbar-context";
import { cn } from "@avazal/ui/lib/utils";

export function ChipOperator({
  field,
  onChange,
  op,
}: {
  readonly field: FilterField;
  readonly onChange: (op: FilterOp) => void;
  readonly op: FilterOp;
}) {
  const { today } = useTableToolbar().meta.dates;
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label={`${field.label} operator, ${OPERATOR_LABEL[op._tag]}`}
        className={cn(PART, "text-ink-faint")}
      >
        {OPERATOR_LABEL[op._tag]}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-40">
        {field.ops.map((tag) => (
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
