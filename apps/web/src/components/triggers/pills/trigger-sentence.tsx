import type { TriggerWhen } from "@avazal/schema/ambient/triggers/trigger";
import type { FilterField } from "@avazal/ui/lib/table-toolbar/filter-field";
import { ConditionsSentence } from "@/components/triggers/pills/conditions-sentence";
import { ScheduleSentence } from "@/components/triggers/pills/schedule-sentence";

const SENTENCE = "flex min-w-0 items-center gap-1.5 overflow-clip";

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
