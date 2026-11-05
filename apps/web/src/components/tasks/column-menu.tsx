import type { TaskField, TaskView } from "@avazal/schema/tasks";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { CaretDownGlyph } from "@/components/tasks/sheet-icons";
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
  children,
  className,
  design,
  edit,
  field,
  view,
}: {
  readonly children?: ReactNode;
  readonly className: string;
  readonly design?: string;
  readonly edit: (change: ViewEdit) => void;
  readonly field: TaskField;
  readonly view: TaskView;
}) {
  const title = field.role === "title";
  return (
    <span
      className={cn(
        "group/head relative flex h-full w-full min-w-0 items-center gap-1.5 has-[[data-head-trigger]:hover]:bg-alpha-4 has-[[data-head-trigger][data-popup-open]]:bg-alpha-4",
        className
      )}
      data-design={design}
    >
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          aria-label={`${field.name} column`}
          className="absolute inset-0 outline-none focus-visible:bg-alpha-4"
          data-head-trigger=""
        />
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
      <span className="pointer-events-none min-w-0 truncate">{field.name}</span>
      <span className="pointer-events-none flex flex-1 justify-end text-icon opacity-0 group-has-[[data-head-trigger]:hover]/head:opacity-100">
        <CaretDownGlyph />
      </span>
      {children}
    </span>
  );
}
