import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { ChipDate } from "@avazal/ui/components/table-toolbar/chips/chip-date";
import { ChipOperator } from "@avazal/ui/components/table-toolbar/chips/chip-operator";
import { ChipText } from "@avazal/ui/components/table-toolbar/chips/chip-text";
import { ChipValues } from "@avazal/ui/components/table-toolbar/chips/chip-values";
import { FilterFields } from "@avazal/ui/components/table-toolbar/filter-fields";
import { ChipCloseGlyph } from "@avazal/ui/components/table-toolbar/sheet-icons";
import {
  CHIP,
  FIELD_ICON,
  PART,
} from "@avazal/ui/lib/styles/table-toolbar/tool-class";
import type { Filter } from "@avazal/ui/lib/table-toolbar/filter";
import type { FilterField } from "@avazal/ui/lib/table-toolbar/filter-field";
import {
  describeFilter,
  valueLabel,
} from "@avazal/ui/lib/table-toolbar/filter-labels";
import {
  removeFilter,
  replaceFilter,
} from "@avazal/ui/lib/table-toolbar/filter-list";
import type { FilterOp } from "@avazal/ui/lib/table-toolbar/filter-op";
import {
  useDesign,
  useTableToolbar,
} from "@avazal/ui/lib/table-toolbar/table-toolbar-context";
import { cn } from "@avazal/ui/lib/utils";

export function FilterChip({
  field,
  filter,
}: {
  readonly field: FilterField;
  readonly filter: Filter;
}) {
  const { actions, meta, state } = useTableToolbar();
  const design = useDesign("chip");
  const { op } = filter;
  const label = `${field.label} ${describeFilter(filter, field, meta.dates)}`;
  const value = valueLabel(filter, field, meta.dates);
  const replace = (next: Filter) =>
    actions.setFilters(replaceFilter(state.filters, filter.fieldId, next));
  const setOp = (next: FilterOp) => replace({ fieldId: field.id, op: next });
  return (
    <fieldset aria-label={label} className={CHIP} data-design={design}>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          aria-label={`Filter field, ${field.label}`}
          className={cn(PART, "pl-2 font-medium text-ink-muted")}
        >
          <span className={FIELD_ICON}>{field.icon}</span>
          {field.label}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-58">
          <FilterFields onPick={replace} />
        </DropdownMenuContent>
      </DropdownMenu>
      <ChipOperator field={field} onChange={setOp} op={op} />
      {op._tag === "Is" || op._tag === "IsNot" ? (
        <ChipValues field={field} label={value} onChange={setOp} />
      ) : null}
      {op._tag === "Before" || op._tag === "After" ? (
        <ChipDate
          date={op.date}
          field={field}
          label={value ?? ""}
          onChange={(date) => setOp({ ...op, date })}
        />
      ) : null}
      {op._tag === "Contains" ? (
        <ChipText
          field={field}
          onChange={(text) => setOp({ _tag: "Contains", text })}
          text={op.text}
        />
      ) : null}
      <button
        aria-label={`Remove ${label}`}
        className={cn(
          PART,
          "w-6 justify-center px-0 text-ink-faint hover:text-ink-secondary"
        )}
        onClick={() =>
          actions.setFilters(removeFilter(state.filters, filter.fieldId))
        }
        type="button"
      >
        <ChipCloseGlyph />
      </button>
    </fieldset>
  );
}
