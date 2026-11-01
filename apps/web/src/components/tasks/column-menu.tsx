import type { TaskField, TaskView } from "@avazal/schema/tasks";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { FieldIcon } from "@/components/tasks/field-icon";
import {
  addFilter,
  groupBy,
  isGroupable,
  sortBy,
  toggleFrozen,
  toggleHidden,
  type ViewEdit,
} from "@/tasks/view-edits";

export function ColumnMenu({
  edit,
  field,
  view,
}: {
  readonly edit: (change: ViewEdit) => void;
  readonly field: TaskField;
  readonly view: TaskView;
}) {
  const title = field.role === "title";
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger className="flex h-full w-full min-w-0 items-center gap-2 px-3 text-left outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4">
        <FieldIcon field={field} />
        <span className="truncate">{field.name}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-52">
        <DropdownMenuItem onClick={() => edit(sortBy(field.id, "asc"))}>
          Sort ascending
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => edit(sortBy(field.id, "desc"))}>
          Sort descending
        </DropdownMenuItem>
        {isGroupable(field) ? (
          <DropdownMenuItem onClick={() => edit(groupBy(field.id))}>
            Group by {field.name}
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem
          onClick={() =>
            edit(addFilter({ fieldId: field.id, op: { _tag: "NotEmpty" } }))
          }
        >
          Only items with {field.name}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {title ? (
          <DropdownMenuItem onClick={() => edit(toggleFrozen)}>
            {view.frozen > 0 ? "Unfreeze column" : "Freeze column"}
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem onClick={() => edit(toggleHidden(field.id))}>
            Hide column
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
