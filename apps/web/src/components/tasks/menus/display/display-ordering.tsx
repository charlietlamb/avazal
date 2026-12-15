import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { DropdownMenuCheckboxItem } from "@avazal/ui/components/overlays/dropdown-menu";
import { SortUpGlyph } from "@avazal/ui/components/table-toolbar/sheet-icons";
import { SELECT_PILL } from "@avazal/ui/lib/styles/table-toolbar/tool-class";
import { cn } from "@avazal/ui/lib/utils";
import { DisplayRow } from "@/components/tasks/menus/display/display-row";
import { DisplaySelect } from "@/components/tasks/menus/display/display-select";
import { useTasks } from "@/components/tasks/tasks-context";
import { sortWords } from "@/tasks/views/sort-label";
import { clearSort, sortBy } from "@/tasks/views/view-edits";

const MANUAL = "Manual";

export function DisplayOrdering() {
  const { edit, source, view } = useTasks("edit", "source", "view");
  const [sort] = view.sorts;
  const sorted = source.fields.find((field) => field.id === sort?.fieldId);
  return (
    <DisplayRow label="Ordering">
      <DisplaySelect label="Ordering" value={sorted?.name ?? MANUAL}>
        <DropdownMenuCheckboxItem
          checked={sorted === undefined}
          onCheckedChange={() => edit(clearSort)}
        >
          {MANUAL}
        </DropdownMenuCheckboxItem>
        {source.fields.map((field) => (
          <DropdownMenuCheckboxItem
            checked={field.id === sorted?.id}
            key={field.id}
            onCheckedChange={() =>
              edit(sortBy(field.id, sort?.direction ?? "asc"))
            }
          >
            {field.name}
          </DropdownMenuCheckboxItem>
        ))}
      </DisplaySelect>
      {sort === undefined || sorted === undefined ? null : (
        <IconButton
          aria-label={`Direction, ${sortWords(sorted, sort.direction)}`}
          className={cn(SELECT_PILL, "w-6 justify-center px-0")}
          onClick={() =>
            edit(sortBy(sorted.id, sort.direction === "asc" ? "desc" : "asc"))
          }
          size={null}
          type="button"
          variant={null}
        >
          <SortUpGlyph
            className={cn(sort.direction === "desc" && "rotate-180")}
          />
        </IconButton>
      )}
    </DisplayRow>
  );
}
