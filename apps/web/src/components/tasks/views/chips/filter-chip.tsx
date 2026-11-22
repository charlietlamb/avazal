import type {
  FilterOp,
  TaskField,
  TaskFilter,
} from "@avazal/schema/tasks/tasks";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { FieldIcon } from "@/components/tasks/cells/field-icon";
import { FilterFields } from "@/components/tasks/menus/filter-fields";
import { ChipCloseGlyph } from "@/components/tasks/table/sheet-icons";
import { useTasks } from "@/components/tasks/tasks-context";
import { FIELD_ICON } from "@/components/tasks/tool-class";
import { ChipDate } from "@/components/tasks/views/chips/chip-date";
import { ChipOperator } from "@/components/tasks/views/chips/chip-operator";
import { CHIP, PART } from "@/components/tasks/views/chips/chip-part";
import { ChipText } from "@/components/tasks/views/chips/chip-text";
import { ChipValues } from "@/components/tasks/views/chips/chip-values";
import { describeFilter, valueLabel } from "@/tasks/filters/filter-choices";
import { removeFilter, replaceFilter } from "@/tasks/views/view-edits";

export function FilterChip({
  field,
  filter,
}: {
  readonly field: TaskField;
  readonly filter: TaskFilter;
}) {
  const { edit, nameOf, source, today } = useTasks();
  const { op } = filter;
  const label = `${field.name} ${describeFilter(filter, field, source, today, nameOf)}`;
  const value = valueLabel(filter, field, source, today, nameOf);
  const replace = (next: TaskFilter) =>
    edit(replaceFilter(filter.fieldId, next));
  const setOp = (next: FilterOp) => replace({ fieldId: field.id, op: next });
  return (
    <span
      aria-label={label}
      className={CHIP}
      data-design="todo-chip"
      role="group"
    >
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          aria-label={`Filter field, ${field.name}`}
          className={cn(PART, "pl-2 font-medium text-ink-muted")}
        >
          <span className={FIELD_ICON}>
            <FieldIcon field={field} />
          </span>
          {field.name}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-58">
          <FilterFields onPick={replace} />
        </DropdownMenuContent>
      </DropdownMenu>
      <ChipOperator field={field} onChange={setOp} op={op} />
      {op._tag === "Is" || op._tag === "IsNot" ? (
        <ChipValues
          field={field}
          label={value}
          onChange={setOp}
          op={op}
          values={op.values}
        />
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
        className={cn(PART, "w-6 justify-center px-0 text-ink-faint hover:text-ink-secondary")}
        onClick={() => edit(removeFilter(filter.fieldId))}
        type="button"
      >
        <ChipCloseGlyph />
      </button>
    </span>
  );
}
