import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { ToolSortGlyph } from "@/components/tasks/table/sheet-icons";
import { useTasks } from "@/components/tasks/tasks-context";
import { TOOL } from "@/components/tasks/tool-class";
import { clearSort, sortBy } from "@/tasks/views/view-edits";

export function SortMenu() {
  const { edit, source, view } = useTasks();
  const [current] = view.sorts;
  const sorted = source.fields.find((field) => field.id === current?.fieldId);
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label="Sort"
        className={TOOL}
        data-active={sorted === undefined ? undefined : ""}
        data-design="todo-tool"
      >
        <ToolSortGlyph />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-52">
        {source.fields.map((field) => (
          <DropdownMenuCheckboxItem
            checked={field.id === current?.fieldId}
            key={field.id}
            onCheckedChange={() =>
              edit(
                sortBy(
                  field.id,
                  field.id === current?.fieldId && current.direction === "asc"
                    ? "desc"
                    : "asc"
                )
              )
            }
          >
            {field.name}
            {field.id === current?.fieldId ? (
              <span className="text-ink-subtle">
                {current.direction === "asc" ? "↑" : "↓"}
              </span>
            ) : null}
          </DropdownMenuCheckboxItem>
        ))}
        {sorted === undefined ? null : (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => edit(clearSort)}>
              Clear sort
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
