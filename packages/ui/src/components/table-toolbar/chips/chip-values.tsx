import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { ValueItems } from "@avazal/ui/components/table-toolbar/value-items";
import { PART } from "@avazal/ui/lib/styles/table-toolbar/tool-class";
import type { FilterField } from "@avazal/ui/lib/table-toolbar/filter-field";
import type { FilterOp } from "@avazal/ui/lib/table-toolbar/filter-op";
import { cn } from "@avazal/ui/lib/utils";

export function ChipValues({
  field,
  label,
  onChange,
}: {
  readonly field: FilterField;
  readonly label: string | null;
  readonly onChange: (op: FilterOp) => void;
}) {
  return (
    <DropdownMenu defaultOpen={label === null} modal={false}>
      <DropdownMenuTrigger
        aria-label={`${field.label} values, ${label ?? "none"}`}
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
          options={field.values("")}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
