import { useSidebar } from "@avazal/ui/components/ui/sidebar/sidebar-provider";
import { useSuspenseQuery } from "@tanstack/react-query";
import { use } from "react";
import {
  chevronDownGlyph,
  searchGlyph,
} from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { Menu } from "@/ledger/components/menu/menu";
import { WorkspaceMark } from "@/ledger/components/shell/workspace-mark";
import { WorkspaceMenu } from "@/ledger/components/shell/workspace-menu";
import { DashboardMenuContext } from "@/ledger/features/command-menu/dashboard-menu-context";
import { sessionOptions } from "@/ledger/queries/settings-queries";

export function SidebarWorkspace() {
  const { setOpenMobile } = useSidebar();
  const setMenuOpen = use(DashboardMenuContext);
  const { data: session } = useSuspenseQuery(sessionOptions());
  return (
    <div className="flex h-10 shrink-0 items-center gap-1 px-0.5">
      <Menu>
        <Menu.Trigger className="flex h-8 min-w-0 cursor-default items-center gap-2.25 rounded-[7px] px-1.5 outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4 data-popup-open:bg-alpha-4">
          <WorkspaceMark />
          <span className="truncate font-semibold text-ink text-sm/5 tracking-[-0.01em]">
            {session.workspace.name}
          </span>
          <Icon className="text-icon" glyph={chevronDownGlyph} size={12} />
        </Menu.Trigger>
        <WorkspaceMenu />
      </Menu>
      <span className="grow basis-0" />
      <button
        aria-label="Search"
        className="flex size-7 shrink-0 items-center justify-center rounded-[7px] text-icon outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4"
        onClick={() => {
          setOpenMobile(false);
          setMenuOpen(true);
        }}
        type="button"
      >
        <Icon glyph={searchGlyph} />
      </button>
    </div>
  );
}
