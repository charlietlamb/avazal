import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { TableToolbarMoreFace } from "@avazal/ui/components/table-toolbar/table-toolbar-more-face";
import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { useDesign } from "@avazal/ui/lib/table-toolbar/table-toolbar-context";

export function TableToolbarTabsMore({
  countOf,
  onChange,
  tabs,
}: {
  readonly countOf: (id: string) => number | string;
  readonly onChange: (tabId: string) => void;
  readonly tabs: readonly { readonly key: string; readonly label: string }[];
}) {
  return (
    <DropdownMenu modal={false}>
      <Tabs.Tab
        active={false}
        className="data-popup-open:bg-chip"
        data-design={useDesign("view-more")}
        render={<DropdownMenuTrigger />}
      >
        <TableToolbarMoreFace />
      </Tabs.Tab>
      <DropdownMenuContent align="start" className="w-56">
        {tabs.map((tab) => (
          <DropdownMenuItem key={tab.key} onClick={() => onChange(tab.key)}>
            <span className="min-w-0 flex-1 truncate">{tab.label}</span>
            <Tabs.Count>{countOf(tab.key)}</Tabs.Count>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
