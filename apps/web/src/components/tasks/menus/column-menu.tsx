import type { TaskField } from "@avazal/schema/tasks/tasks";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { FieldIcon } from "@/components/tasks/cells/field-icon";
import {
  PaneDownGlyph,
  SectionCaretGlyph,
  SortUpGlyph,
  ToolGroupGlyph,
  TuneGlyph,
} from "@/components/tasks/table/sheet-icons";
import { useTasks } from "@/components/tasks/tasks-context";
import { filterChoices } from "@/tasks/filters/filter-choices";
import {
  addFilter,
  groupBy,
  isGroupable,
  sortBy,
  toggleHidden,
} from "@/tasks/views/view-edits";

const ICON = "flex w-3.5 justify-center text-icon";

export function ColumnMenu({
  className,
  design,
  field,
}: {
  readonly className: string;
  readonly design?: string;
  readonly field: TaskField;
}) {
  const { edit, nameOf, source, today, view } = useTasks();
  const sorted = view.sorts[0]?.fieldId === field.id;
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
          aria-label={`${field.name} field`}
          className="absolute inset-0 outline-none focus-visible:inset-ring focus-visible:inset-ring-ink-muted"
          data-head-trigger=""
        />
        <DropdownMenuContent
          align="start"
          alignOffset={24}
          className="w-52.5"
          sideOffset={2}
        >
          <DropdownMenuItem onClick={() => edit(sortBy(field.id, "asc"))}>
            <span className={ICON}>
              <SortUpGlyph />
            </span>
            Sort ascending
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => edit(sortBy(field.id, "desc"))}>
            <span className={ICON}>
              <PaneDownGlyph />
            </span>
            Sort descending
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <span className={ICON}>
                <TuneGlyph />
              </span>
              Filter
            </DropdownMenuSubTrigger>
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
          {isGroupable(field) ? (
            <DropdownMenuItem onClick={() => edit(groupBy(field.id))}>
              <span className={ICON}>
                <ToolGroupGlyph />
              </span>
              Group by field
            </DropdownMenuItem>
          ) : null}
          {field.role === "title" ? null : (
            <DropdownMenuItem onClick={() => edit(toggleHidden(field.id))}>
              <span className={ICON} />
              Hide field
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <span className="pointer-events-none flex text-icon [&_svg]:size-3">
        <FieldIcon field={field} />
      </span>
      <span
        className={cn(
          "pointer-events-none min-w-0 truncate group-has-[[data-head-trigger]:hover]/head:text-ink",
          sorted && "text-ink"
        )}
      >
        {field.name}
      </span>
      {sorted ? (
        <span className="pointer-events-none flex text-ink">
          <SortUpGlyph
            className={cn(view.sorts[0]?.direction === "desc" && "rotate-180")}
          />
        </span>
      ) : null}
      <span className="pointer-events-none hidden flex-1 justify-end text-ink-muted group-has-[[data-head-trigger]:hover]/head:flex">
        <SectionCaretGlyph />
      </span>
    </span>
  );
}
