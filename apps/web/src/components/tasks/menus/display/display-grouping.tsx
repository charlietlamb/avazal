import { DropdownMenuCheckboxItem } from "@avazal/ui/components/overlays/dropdown-menu";
import { DisplayRow } from "@/components/tasks/menus/display/display-row";
import { DisplaySelect } from "@/components/tasks/menus/display/display-select";
import { useTasks } from "@/components/tasks/tasks-context";
import { groupBy, isGroupable } from "@/tasks/views/view-edits";

const NONE = "No grouping";

export function DisplayGrouping() {
  const { edit, source, view } = useTasks();
  const grouped = source.fields.find((field) => field.id === view.groupBy);
  return (
    <DisplayRow label="Grouping">
      <DisplaySelect label="Grouping" value={grouped?.name ?? NONE}>
        <DropdownMenuCheckboxItem
          checked={grouped === undefined}
          onCheckedChange={() => edit(groupBy(null))}
        >
          {NONE}
        </DropdownMenuCheckboxItem>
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
