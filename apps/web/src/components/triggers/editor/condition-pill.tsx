import type { Filter } from "@avazal/schema/filters/filter";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { ValueItems } from "@avazal/ui/components/table-toolbar/value-items";
import type { FilterField } from "@avazal/ui/lib/table-toolbar/filter-field";
import {
  addFilter,
  removeFilter,
} from "@avazal/ui/lib/table-toolbar/filter-list";
import { useTableToolbar } from "@avazal/ui/lib/table-toolbar/table-toolbar-context";
import { Fragment } from "react";
import { ClauseLead } from "@/components/triggers/pills/clause-lead";
import { TriggerPill } from "@/components/triggers/pills/trigger-pill";
import {
  type Clause,
  clauseLabel,
  isComplete,
} from "@/triggers/trigger-sentence";

export function ConditionPill({
  clause,
  fields,
}: {
  readonly clause: Clause;
  readonly fields: ReadonlyMap<string, FilterField>;
}) {
  const { actions, state } = useTableToolbar();
  const label = clauseLabel(clause, fields);
  const set = (filter: Filter) =>
    actions.setFilters(
      isComplete(filter)
        ? addFilter(state.filters, filter)
        : removeFilter(state.filters, filter.fieldId)
    );
  const sections = clause.fieldIds.flatMap((id) => {
    const field = fields.get(id);
    return field === undefined ? [] : [field];
  });
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        render={
          <TriggerPill
            chevron
            lead={<ClauseLead clause={clause} label={label} />}
            render={<button type="button" />}
          />
        }
      >
        {label}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="max-h-80 w-52 overflow-y-auto"
      >
        {sections.map((field, index) => (
          <Fragment key={field.id}>
            {index === 0 ? null : <DropdownMenuSeparator />}
            {sections.length > 1 ? (
              <DropdownMenuLabel>{field.label}</DropdownMenuLabel>
            ) : null}
            <ValueItems field={field} onPick={set} options={field.values("")} />
          </Fragment>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() =>
            actions.setFilters(
              clause.fieldIds.reduce(removeFilter, state.filters)
            )
          }
        >
          Remove condition
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
