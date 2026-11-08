import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { ToolGroupGlyph } from "@/components/tasks/table/sheet-icons";
import { useTasks } from "@/components/tasks/tasks-context";
import { TOOL } from "@/components/tasks/tool-class";
import { groupBy, isGroupable } from "@/tasks/views/view-edits";

export function GroupMenu() {
  const { edit, source, view } = useTasks();
  const grouped = source.fields.find((field) => field.id === view.groupBy);
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label="Group"
        className={TOOL}
        data-active={grouped === undefined ? undefined : ""}
        data-design="todo-tool"
      >
        <ToolGroupGlyph />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-52">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Group by</DropdownMenuLabel>
          <DropdownMenuCheckboxItem
            checked={grouped === undefined}
            onCheckedChange={() => edit(groupBy(null))}
          >
            None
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
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
