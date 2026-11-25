import type { Filter } from "@avazal/schema/filters/filter";
import { FilterMenu } from "@avazal/ui/components/table-toolbar/filter-menu";
import { TableToolbar } from "@avazal/ui/components/table-toolbar/table-toolbar";
import type { FilterField } from "@avazal/ui/lib/table-toolbar/filter-field";
import { Fragment } from "react";
import { AboutPill } from "@/components/triggers/editor/about-pill";
import { ConditionPill } from "@/components/triggers/editor/condition-pill";
import { ClauseWord } from "@/components/triggers/pills/clause-word";
import { NO_DATES } from "@/triggers/trigger-fields";
import { clausesOf } from "@/triggers/trigger-sentence";

export function TriggerWhen({
  byId,
  fields,
  onChange,
  when,
}: {
  readonly byId: ReadonlyMap<string, FilterField>;
  readonly fields: readonly FilterField[];
  readonly onChange: (when: readonly Filter[]) => void;
  readonly when: readonly Filter[];
}) {
  const taken = new Set(when.map((filter) => filter.fieldId));
  return (
    <TableToolbar
      actions={{ setFilters: onChange, setSearch: () => undefined }}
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
