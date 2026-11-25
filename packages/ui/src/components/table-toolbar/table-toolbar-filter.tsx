import { FilterMenu } from "@avazal/ui/components/table-toolbar/filter-menu";
import { FilterGlyph } from "@avazal/ui/components/table-toolbar/sheet-icons";
import { toolPill } from "@avazal/ui/lib/styles/table-toolbar/tool-class";
import { useTableToolbar } from "@avazal/ui/lib/table-toolbar/table-toolbar-context";

export function TableToolbarFilter() {
  const { filters } = useTableToolbar().state;
  return (
    <FilterMenu className={toolPill(filters.length > 0)} shortcut="f">
      <FilterGlyph />
      Filter
    </FilterMenu>
  );
}
