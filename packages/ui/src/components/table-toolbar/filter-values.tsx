import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSubContent,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { ValueItems } from "@avazal/ui/components/table-toolbar/value-items";
import type { Filter } from "@avazal/ui/lib/table-toolbar/filter";
import {
  type FilterField,
  takesValues,
} from "@avazal/ui/lib/table-toolbar/filter-field";
import { boundChoices } from "@avazal/ui/lib/table-toolbar/filter-ops";
import { useTableToolbar } from "@avazal/ui/lib/table-toolbar/table-toolbar-context";

export function FilterValues({
  field,
  onPick,
}: {
  readonly field: FilterField;
  readonly onPick: (filter: Filter) => void;
}) {
  const { dates } = useTableToolbar().meta;
  const bounds = boundChoices(field, dates.today);
  const values = takesValues(field) ? field.values("") : [];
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
