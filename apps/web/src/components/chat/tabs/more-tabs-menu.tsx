import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { Link } from "@tanstack/react-router";
import type { TabEntry } from "@/chat/channels/conversation-tabs";
import { panelSearch } from "@/chat/search/chat-search-patches";
import { MoreTabsFace } from "@/components/chat/tabs/more-tabs-face";
import { TAB_ICONS } from "@/components/chat/tabs/tab-icons";

export function MoreTabsMenu({ tabs }: { readonly tabs: readonly TabEntry[] }) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger render={<Tabs.Tab active={false} />}>
        <MoreTabsFace />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-60">
        {tabs.map((tab) => {
          const TabIcon = TAB_ICONS[tab.panel.kind];
          return (
            <DropdownMenuItem
              key={tab.key}
              render={<Link search={panelSearch(tab.panel)} to="." />}
            >
              <TabIcon aria-hidden="true" />
              <span className="flex-1 truncate">{tab.label}</span>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
