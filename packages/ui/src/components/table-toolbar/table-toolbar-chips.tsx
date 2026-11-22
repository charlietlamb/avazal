import { FilterChip } from "@avazal/ui/components/table-toolbar/chips/filter-chip";
import { FilterMenu } from "@avazal/ui/components/table-toolbar/filter-menu";
import { PlusGlyph } from "@avazal/ui/components/table-toolbar/sheet-icons";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import {
  useDesign,
  useTableToolbar,
} from "@avazal/ui/lib/table-toolbar/table-toolbar-context";
import { cn } from "@avazal/ui/lib/utils";

const GHOST = cn(
  buttonVariants({ variant: "ghost", size: "compact-sm" }),
  "shrink-0 gap-1 px-1.5 font-normal text-ink-muted hover:text-ink [&_svg]:size-3"
);

export function TableToolbarChips() {
  const { actions, meta, state } = useTableToolbar();
  const design = useDesign("chips");
  const byId = new Map(meta.fields.map((field) => [field.id, field]));
  const chips = state.filters.flatMap((filter) => {
    const field = byId.get(filter.fieldId);
    return field === undefined ? [] : [{ field, filter }];
  });
  if (chips.length === 0) {
    return null;
  }
  return (
    <div
      className="flex h-10 min-w-0 shrink-0 items-center gap-1.5"
      data-design={design}
    >
      {chips.map(({ field, filter }) => (
        <FilterChip field={field} filter={filter} key={filter.fieldId} />
      ))}
      <FilterMenu className={GHOST}>
        <PlusGlyph />
        Add filter
      </FilterMenu>
      <span className="grow" />
      <button
        className={GHOST}
        onClick={() => actions.setFilters([])}
        type="button"
      >
        Clear
      </button>
    </div>
  );
}
