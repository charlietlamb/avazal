import { ExternalId } from "@avazal/schema/chat/ids";
import type { TaskField } from "@avazal/schema/tasks/tasks";
import { ChoiceDot } from "@/components/tasks/cells/choice-dot";
import { PeopleView } from "@/components/tasks/cells/people-view";
import { groupLead } from "@/components/tasks/table/group-lead";
import { useTasks } from "@/components/tasks/tasks-context";

export function LaneLead({
  field,
  laneKey,
}: {
  readonly field: TaskField;
  readonly laneKey: string | null;
}) {
  const { source } = useTasks("source");
  const lead = groupLead(source, field.id, laneKey);
  if (lead !== null || laneKey === null) {
    return lead;
  }
  if (field.type._tag === "Person") {
    return <PeopleView ids={[ExternalId.make(laneKey)]} place="list" />;
  }
  const option =
    field.type._tag === "Choice"
      ? field.type.options.find((entry) => entry.id === laneKey)
      : undefined;
  return option === undefined ? null : <ChoiceDot option={option} />;
}
