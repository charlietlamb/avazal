import type { TaskField } from "@avazal/schema/tasks/tasks";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { TuneGlyph } from "@/components/tasks/table/sheet-icons";
import { useTasks } from "@/components/tasks/tasks-context";
import { TOOL } from "@/components/tasks/tool-class";
import { filterChoices } from "@/tasks/filters/filter-choices";
import { addFilter } from "@/tasks/views/view-edits";

const isFilterable = (field: TaskField) =>
  field.role !== "title" && field.role !== "done";

export function FilterMenu() {
  const { edit, nameOf, source, today, view } = useTasks();
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label="Filter"
        className={TOOL}
        data-active={view.filters.length > 0 ? "" : undefined}
        data-design="todo-tool"
      >
        <TuneGlyph />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-50">
        {source.fields.filter(isFilterable).map((field) => (
          <DropdownMenuSub key={field.id}>
            <DropdownMenuSubTrigger>{field.name}</DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="max-h-80 overflow-y-auto">
              {filterChoices(field, source, today, nameOf).map((choice) => (
                <DropdownMenuItem
                  key={JSON.stringify(choice.op)}
                  onClick={() =>
                    edit(addFilter({ fieldId: field.id, op: choice.op }))
                  }
                >
                  {choice.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
