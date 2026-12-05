import { useSidebar } from "@avazal/ui/components/ui/sidebar/sidebar-provider";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
  chevronDownGlyph,
  searchGlyph,
} from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { Menu } from "@/ledger/components/menu/menu";
import { WorkspaceMenu } from "@/ledger/components/shell/workspace-menu";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import { WorkspaceIcon } from "@/ledger/components/workspace-icon/workspace-icon";
import { setDashboardMenuOpen } from "@/ledger/features/command-menu/dashboard-menu-store";
import { sessionOptions } from "@/ledger/queries/settings-queries";

export function SidebarWorkspace() {
  const { setOpenMobile } = useSidebar();
  const { data: session } = useSuspenseQuery(sessionOptions());
  return (
    <div className="flex h-10 shrink-0 items-center gap-1 px-0.5">
      <Menu>
        <Menu.Trigger className="flex h-8 min-w-0 cursor-default items-center gap-2.25 rounded-[7px] px-1.5 outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4 data-popup-open:bg-alpha-4">
          <WorkspaceIcon logo={session.workspace.logo} size={20} />
          <TruncatedText className="font-semibold text-ink text-sm/5 tracking-[-0.01em]">
            {session.workspace.name}
          </TruncatedText>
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
          setDashboardMenuOpen(true);
        }}
        type="button"
      >
        <Icon glyph={searchGlyph} />
      </button>
    </div>
  );
}
