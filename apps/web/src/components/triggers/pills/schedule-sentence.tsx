import type { ScheduleWhen } from "@avazal/schema/ambient/triggers/trigger";
import type { FilterField } from "@avazal/ui/lib/table-toolbar/filter-field";
import { HashIcon } from "@/components/chat/chat-icons";
import { ChipPill } from "@/components/pills/chip-pill";
import { ClauseWord } from "@/components/triggers/pills/clause-word";
import { clockLabel, daysLabel } from "@/triggers/schedule-days";

export function ScheduleSentence({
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
