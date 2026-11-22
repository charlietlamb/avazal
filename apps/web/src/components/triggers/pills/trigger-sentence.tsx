import type { Filter } from "@avazal/schema/filters/filter";
import type { FilterField } from "@avazal/ui/lib/table-toolbar/filter-field";
import { Fragment } from "react";
import { ClauseLead } from "@/components/triggers/pills/clause-lead";
import { ClauseWord } from "@/components/triggers/pills/clause-word";
import { TriggerPill } from "@/components/triggers/pills/trigger-pill";
import { clauseLabel, clausesOf } from "@/triggers/trigger-sentence";

export function TriggerSentence({
  fields,
  when,
}: {
  readonly fields: ReadonlyMap<string, FilterField>;
  readonly when: readonly Filter[];
}) {
  return (
    <span className="flex min-w-0 items-center gap-1.5 overflow-clip">
      {clausesOf(when).map((clause) => {
        const label = clauseLabel(clause, fields);
        return (
          <Fragment key={clause.key}>
            <ClauseWord>{clause.connector}</ClauseWord>
            <TriggerPill
              className="shrink-0"
              lead={<ClauseLead clause={clause} label={label} />}
            >
              {label}
            </TriggerPill>
          </Fragment>
        );
      })}
    </span>
  );
}
