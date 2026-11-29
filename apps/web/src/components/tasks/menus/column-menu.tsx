import type { TaskField } from "@avazal/schema/tasks/tasks";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { FilterValues } from "@avazal/ui/components/table-toolbar/filter-values";
import {
  FilterGlyph,
  PaneDownGlyph,
  SectionCaretGlyph,
  SortUpGlyph,
  ToolGroupGlyph,
} from "@avazal/ui/components/table-toolbar/sheet-icons";
import { MENU_ICON as ICON } from "@avazal/ui/lib/styles/table-toolbar/tool-class";
import { addFilter } from "@avazal/ui/lib/table-toolbar/filter-list";
import { useTableToolbar } from "@avazal/ui/lib/table-toolbar/table-toolbar-context";
import { cn } from "@avazal/ui/lib/utils";
import { FieldIcon } from "@/components/tasks/cells/field-icon";
import { useTasks } from "@/components/tasks/tasks-context";
import {
  groupBy,
  isGroupable,
  sortBy,
  toggleHidden,
} from "@/tasks/views/view-edits";

export function ColumnMenu({
  className,
  design,
  field,
}: {
  readonly className: string;
  readonly design?: string;
  readonly field: TaskField;
}) {
  const { edit, view } = useTasks("edit", "view");
  const toolbar = useTableToolbar();
  const filterField = toolbar.meta.fields.find(
    (entry) => entry.id === field.id
  );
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
          {filterField === undefined ? null : (
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <span className={ICON}>
                  <FilterGlyph />
                </span>
                Filter
              </DropdownMenuSubTrigger>
              <FilterValues
                field={filterField}
                onPick={(filter) =>
                  toolbar.actions.setFilters(
                    addFilter(toolbar.state.filters, filter)
                  )
                }
              />
            </DropdownMenuSub>
          )}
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
      <span className="pointer-events-none flex text-ink-faint [&_svg]:size-3">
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
