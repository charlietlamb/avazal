import { TableToolbarAction } from "@avazal/ui/components/table-toolbar/table-toolbar-action";
import { TableToolbarBar } from "@avazal/ui/components/table-toolbar/table-toolbar-bar";
import { TableToolbarChips } from "@avazal/ui/components/table-toolbar/table-toolbar-chips";
import { TableToolbarChoice } from "@avazal/ui/components/table-toolbar/table-toolbar-choice";
import { TableToolbarFilter } from "@avazal/ui/components/table-toolbar/table-toolbar-filter";
import { TableToolbarRoot } from "@avazal/ui/components/table-toolbar/table-toolbar-root";
import { TableToolbarSearch } from "@avazal/ui/components/table-toolbar/table-toolbar-search";
import { TableToolbarTabs } from "@avazal/ui/components/table-toolbar/table-toolbar-tabs";

export const TableToolbar = Object.assign(TableToolbarRoot, {
  Action: TableToolbarAction,
  Bar: TableToolbarBar,
  Chips: TableToolbarChips,
  Choice: TableToolbarChoice,
  Filter: TableToolbarFilter,
  Search: TableToolbarSearch,
  Tabs: TableToolbarTabs,
});
