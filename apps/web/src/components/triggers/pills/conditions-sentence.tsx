import type { Filter } from "@avazal/schema/filters/filter";
import type { FilterField } from "@avazal/ui/lib/table-toolbar/filter-field";
import { Fragment } from "react";
import { ChipPill } from "@/components/pills/chip-pill";
import { ClauseLead } from "@/components/triggers/pills/clause-lead";
import { ClauseWord } from "@/components/triggers/pills/clause-word";
import { clauseLabel, clausesOf } from "@/triggers/trigger-sentence";

export function ConditionsSentence({
  conditions,
  fields,
}: {
  readonly conditions: readonly Filter[];
  readonly fields: ReadonlyMap<string, FilterField>;
}) {
  return clausesOf(conditions).map((clause) => {
    const label = clauseLabel(clause, fields);
    return (
      <Fragment key={clause.key}>
        <ClauseWord>{clause.connector}</ClauseWord>
        <ChipPill
          className="shrink-0"
          lead={<ClauseLead clause={clause} label={label} />}
        >
          {label}
        </ChipPill>
      </Fragment>
    );
  });
}
