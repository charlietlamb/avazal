import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { Tabs } from "@avazal/ui/components/tabs";
import { MENU_HINT } from "@avazal/ui/lib/popup";
import { CaretDownIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { panelSearch } from "@/chat/chat-view";
import type { TabEntry } from "@/chat/conversation-tabs";
import { TAB_ICONS } from "@/components/chat/tabs/tab-icons";

export function MoreTabsFace() {
  return (
    <>
      <Tabs.Label>More</Tabs.Label>
      <CaretDownIcon aria-hidden="true" className="size-2.5" />
    </>
  );
}

export function MoreTabsMenu({ tabs }: { readonly tabs: readonly TabEntry[] }) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger render={<Tabs.Tab active={false} />}>
        <MoreTabsFace />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-60">
        {tabs.map((tab) => (
          <DropdownMenuItem
            key={tab.key}
            render={<Link search={panelSearch(tab.panel)} to="." />}
          >
            {TAB_ICONS[tab.panel.kind]}
            <span className="flex-1 truncate">{tab.label}</span>
            {tab.count === null ? null : (
              <span className={MENU_HINT}>{tab.count}</span>
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
