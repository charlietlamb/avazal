import { fieldWithRole } from "@avazal/schema/tasks/tasks";
import { DropdownMenuCheckboxItem } from "@avazal/ui/components/overlays/dropdown-menu";
import { DisplayRow } from "@/components/tasks/menus/display/display-row";
import { DisplaySelect } from "@/components/tasks/menus/display/display-select";
import { useTasks } from "@/components/tasks/tasks-context";
import { DUE_WINDOWS } from "@/tasks/views/due-windows";
import { groupBy, isGroupable } from "@/tasks/views/view-edits";

const NONE = "No grouping";
const DUE_LABEL = "Due window";

export function DisplayGrouping() {
  const { edit, source, view } = useTasks("edit", "source", "view");
  const grouped = source.fields.find((field) => field.id === view.groupBy);
  const due = fieldWithRole(source.fields, "due");
  const byDue = view.groupBy === DUE_WINDOWS;
  return (
    <DisplayRow label="Grouping">
      <DisplaySelect
        label="Grouping"
        value={byDue ? DUE_LABEL : (grouped?.name ?? NONE)}
      >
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
        {source.fields.filter(isGroupable).map((field) => (
          <DropdownMenuCheckboxItem
            checked={field.id === view.groupBy}
            key={field.id}
            onCheckedChange={() => edit(groupBy(field.id))}
          >
            {field.name}
          </DropdownMenuCheckboxItem>
        ))}
      </DisplaySelect>
    </DisplayRow>
  );
}
