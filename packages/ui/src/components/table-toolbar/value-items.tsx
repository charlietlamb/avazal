import { DropdownMenuCheckboxItem } from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_COUNT } from "@avazal/ui/lib/styles/table-toolbar/tool-class";
import type { Filter } from "@avazal/ui/lib/table-toolbar/filter";
import type {
  FilterField,
  FilterValue,
} from "@avazal/ui/lib/table-toolbar/filter-field";
import type { FilterOp } from "@avazal/ui/lib/table-toolbar/filter-op";
import { toggleValue } from "@avazal/ui/lib/table-toolbar/filter-ops";
import { useTableToolbar } from "@avazal/ui/lib/table-toolbar/table-toolbar-context";
import type { ReactNode } from "react";

const NONE: FilterOp = { _tag: "Is", values: [] };

export function ValueItems({
  field,
  lead,
  onPick,
  options,
}: {
  readonly field: FilterField;
  readonly lead?: ReactNode;
  readonly onPick: (filter: Filter) => void;
  readonly options: readonly FilterValue[];
}) {
  const { filters } = useTableToolbar().state;
  const op = filters.find((filter) => filter.fieldId === field.id)?.op ?? NONE;
  const selected = new Set(
    op._tag === "Is" || op._tag === "IsNot" ? op.values : []
  );
  return options.map((option) => (
    <DropdownMenuCheckboxItem
      checked={selected.has(option.id)}
      closeOnClick={false}
      key={option.id}
      onCheckedChange={() =>
        onPick({
          fieldId: field.id,
          op: toggleValue(op, option.id, option.aliases),
        })
      }
    >
      {lead}
      {(option.depth ?? 0) > 0 ? <span className="w-3 shrink-0" /> : null}
      {option.icon}
      <span className="min-w-0 truncate">{option.label}</span>
      {option.detail === undefined ? null : (
        <span className="shrink-0 text-ink-muted text-xs">{option.detail}</span>
      )}
      <span className="flex-1" />
      {option.count === undefined ? null : (
        <span className={MENU_COUNT}>{option.count}</span>
      )}
    </DropdownMenuCheckboxItem>
  ));
}
