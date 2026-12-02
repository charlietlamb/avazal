import { fieldWithRole } from "@avazal/schema/tasks/tasks";
import { DropdownMenuCheckboxItem } from "@avazal/ui/components/overlays/dropdown-menu";
import { DisplayRow } from "@/components/tasks/menus/display/display-row";
import { DisplaySelect } from "@/components/tasks/menus/display/display-select";
import { useTasks } from "@/components/tasks/tasks-context";
import {
  GROUP_LEVELS,
  groupByLevel,
  groupFieldOf,
  groupingLabel,
} from "@/tasks/agents/agent-group";
import { DUE_WINDOWS } from "@/tasks/views/due-windows";
import { groupBy, isGroupable } from "@/tasks/views/view-edits";

const NONE = "No grouping";
const DUE_LABEL = "Due window";

export function DisplayGrouping() {
  const { edit, source, view } = useTasks("edit", "source", "view");
  const grouped = groupFieldOf(source.fields, view.groupBy);
  const due = fieldWithRole(source.fields, "due");
  const byDue = view.groupBy === DUE_WINDOWS;
  const current =
    grouped === undefined ? NONE : groupingLabel(grouped, view.groupBy);
  const options = source.fields.filter(isGroupable).flatMap((field) =>
    field.type._tag === "Agent"
      ? GROUP_LEVELS.map((level) => {
          const id = groupByLevel(field.id, level);
          return { id, label: groupingLabel(field, id) };
        })
      : [{ id: field.id, label: field.name }]
  );
  return (
    <DisplayRow label="Grouping">
      <DisplaySelect label="Grouping" value={byDue ? DUE_LABEL : current}>
        <DropdownMenuCheckboxItem
          checked={grouped === undefined && !byDue}
          onCheckedChange={() => edit(groupBy(null))}
        >
          {NONE}
        </DropdownMenuCheckboxItem>
        {due === undefined ? null : (
          <DropdownMenuCheckboxItem
            checked={byDue}
            onCheckedChange={() => edit(groupBy(DUE_WINDOWS))}
          >
            {DUE_LABEL}
          </DropdownMenuCheckboxItem>
        )}
        {options.map((option) => (
          <DropdownMenuCheckboxItem
            checked={option.id === view.groupBy}
            key={option.id}
            onCheckedChange={() => edit(groupBy(option.id))}
          >
            {option.label}
          </DropdownMenuCheckboxItem>
        ))}
      </DisplaySelect>
    </DisplayRow>
  );
}
