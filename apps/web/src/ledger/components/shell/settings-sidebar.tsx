import { SettingsFrame } from "@avazal/ui/components/settings-frame/settings-frame";
import { Link } from "@tanstack/react-router";
import { backGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import {
  ACCOUNT_SETTINGS,
  LOG_PATH,
  WORKSPACE_SETTINGS,
} from "@/ledger/components/shell/dashboard-pages";
import { DashboardSidebar } from "@/ledger/components/shell/dashboard-sidebar";
import { NavLink } from "@/ledger/components/shell/nav-link";
import { SidebarToggle } from "@/ledger/components/shell/sidebar-toggle";
import { SidebarUser } from "@/ledger/components/shell/sidebar-user";

const GROUPS = [
  { label: "Account", pages: ACCOUNT_SETTINGS },
  { label: "Workspace", pages: WORKSPACE_SETTINGS },
] as const;

export function SettingsSidebar() {
  return (
    <DashboardSidebar label="Settings">
      <div className="flex h-10 shrink-0 items-center gap-0.5 pr-8">
        <Link
          className="flex h-8 grow items-center gap-2 px-2 font-semibold text-ink text-sm/5 tracking-heading outline-none"
          to={LOG_PATH}
        >
          <Icon className="text-icon" glyph={backGlyph} />
          Settings
        </Link>
        <SidebarToggle />
      </div>
      <div className="mt-2 flex flex-col gap-4.75">
        {GROUPS.map((group) => (
          <SettingsFrame.NavGroup key={group.label} label={group.label}>
            {group.pages.map((page) => (
              <NavLink glyph={page.glyph} key={page.to} to={page.to}>
                {page.label}
              </NavLink>
            ))}
          </SettingsFrame.NavGroup>
        ))}
      </div>
      <div className="mt-auto">
        <SidebarUser />
      </div>
    </DashboardSidebar>
  );
}
