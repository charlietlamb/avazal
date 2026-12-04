import type { Filter } from "@avazal/contracts/filters/filter";
import { TriggerCondition } from "@avazal/schema/ambient/triggers/trigger";
import { FilterMenu } from "@avazal/ui/components/table-toolbar/filter-menu";
import { TableToolbar } from "@avazal/ui/components/table-toolbar/table-toolbar";
import type { FilterField } from "@avazal/ui/lib/table-toolbar/filter-field";
import { Schema } from "effect";
import { Fragment } from "react";
import { AboutPill } from "@/components/triggers/editor/about-pill";
import { ConditionPill } from "@/components/triggers/editor/condition-pill";
import { ClauseWord } from "@/components/triggers/pills/clause-word";
import { NO_DATES } from "@/triggers/trigger-fields";
import { clausesOf } from "@/triggers/trigger-sentence";

const isTriggerCondition = Schema.is(TriggerCondition);

export function TriggerWhen({
  byId,
  fields,
  onChange,
  when,
}: {
  readonly byId: ReadonlyMap<string, FilterField>;
  readonly fields: readonly FilterField[];
  readonly onChange: (when: readonly TriggerCondition[]) => void;
  readonly when: readonly TriggerCondition[];
}) {
  const taken = new Set<string>(when.map((filter) => filter.fieldId));
  return (
    <TableToolbar
      actions={{
        setFilters: (filters: readonly Filter[]) =>
          onChange(filters.filter(isTriggerCondition)),
        setSearch: () => undefined,
      }}
      meta={{
        dates: NO_DATES,
        design: "trigger-when",
        fields: fields.map((field) => ({
          ...field,
          hidden: taken.has(field.id),
        })),
      }}
      state={{ filters: when, search: "" }}
    >
      <span className="flex min-w-0 flex-wrap items-center gap-1.5">
        {clausesOf(when).map((clause) => (
          <Fragment key={clause.key}>
            <ClauseWord>{clause.connector}</ClauseWord>
            {clause.key === "about" && clause.filters[0] !== undefined ? (
              <AboutPill filter={clause.filters[0]} />
            ) : (
              <ConditionPill clause={clause} fields={byId} />
            )}
          </Fragment>
        ))}
        <FilterMenu
          align="start"
          className="ml-0.5 text-ink-muted text-label leading-4.5 outline-none hover:text-ink focus-visible:text-ink"
        >
          + condition
        </FilterMenu>
      </span>
    </TableToolbar>
  );
}
