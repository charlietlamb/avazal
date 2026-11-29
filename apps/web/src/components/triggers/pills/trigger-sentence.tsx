import type {
  ScheduleWhen,
  TriggerWhen,
} from "@avazal/schema/ambient/triggers/trigger";
import type { Filter } from "@avazal/schema/filters/filter";
import type { FilterField } from "@avazal/ui/lib/table-toolbar/filter-field";
import { Fragment } from "react";
import { HashIcon } from "@/components/chat/chat-icons";
import { ChipPill } from "@/components/pills/chip-pill";
import { ClauseLead } from "@/components/triggers/pills/clause-lead";
import { ClauseWord } from "@/components/triggers/pills/clause-word";
import { clockLabel, daysLabel } from "@/triggers/schedule-days";
import { clauseLabel, clausesOf } from "@/triggers/trigger-sentence";

const SENTENCE = "flex min-w-0 items-center gap-1.5 overflow-clip";

function ConditionsSentence({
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

function ScheduleSentence({
  fields,
  when,
}: {
  readonly fields: ReadonlyMap<string, FilterField>;
  readonly when: ScheduleWhen;
}) {
  const place = fields.get("where");
  return (
    <>
      <ChipPill className="shrink-0">{daysLabel(when.days)}</ChipPill>
      <ClauseWord>at</ClauseWord>
      <ChipPill className="shrink-0">{clockLabel(when.at)}</ChipPill>
      {when.reads.length === 0 ? null : <ClauseWord>reads</ClauseWord>}
      {when.reads.map((id) => (
        <ChipPill
          className="shrink-0"
          key={id}
          lead={<HashIcon className="size-2.5 shrink-0 text-icon" />}
        >
          {place?.valueLabel(id) ?? "channel"}
        </ChipPill>
      ))}
    </>
  );
}

export function TriggerSentence({
  fields,
  when,
}: {
  readonly fields: ReadonlyMap<string, FilterField>;
  readonly when: TriggerWhen;
}) {
  return (
    <span className={SENTENCE}>
      {when._tag === "Message" ? (
        <ConditionsSentence conditions={when.conditions} fields={fields} />
      ) : (
        <ScheduleSentence fields={fields} when={when} />
      )}
    </span>
  );
}
