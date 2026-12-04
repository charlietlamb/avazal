import {
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { FilterValues } from "@avazal/ui/components/table-toolbar/filter-values";
import {
  FIELD_ICON,
  MENU_COUNT,
} from "@avazal/ui/lib/styles/table-toolbar/tool-class";
import type { Filter } from "@avazal/ui/lib/table-toolbar/filter";
import type { FilterField } from "@avazal/ui/lib/table-toolbar/filter-field";

export function FilterFieldItem({
  field,
  onPick,
}: {
  readonly field: FilterField;
  readonly onPick: (filter: Filter) => void;
}) {
  const icon = <span className={FIELD_ICON}>{field.icon}</span>;
  if (field.ops[0] === "Contains") {
    return (
      <DropdownMenuItem
        onClick={() =>
          onPick({ fieldId: field.id, op: { _tag: "Contains", text: "" } })
        }
      >
        {icon}
        {field.label}
        <span className={MENU_COUNT}>contains</span>
      </DropdownMenuItem>
    );
  }
  if (field.ops[0] === "NotEmpty") {
    return (
      <DropdownMenuItem
        onClick={() => onPick({ fieldId: field.id, op: { _tag: "NotEmpty" } })}
      >
        {icon}
        {field.label}
      </DropdownMenuItem>
    );
  }
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        {icon}
        {field.label}
      </DropdownMenuSubTrigger>
      <FilterValues field={field} onPick={onPick} />
    </DropdownMenuSub>
  );
}
