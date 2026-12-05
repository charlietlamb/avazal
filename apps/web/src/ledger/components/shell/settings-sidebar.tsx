import { SettingsFrame } from "@avazal/ui/components/settings-frame/settings-frame";
import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { Link } from "@tanstack/react-router";
import { backGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import {
  notificationsGlyph,
  profileGlyph,
} from "@/ledger/components/icon/glyphs/nav-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { WORKSPACE_SETTINGS } from "@/ledger/components/shell/dashboard-pages";
import { DashboardSidebar } from "@/ledger/components/shell/dashboard-sidebar";
import { NavLink } from "@/ledger/components/shell/nav-link";
import { NAV_ROW } from "@/ledger/components/shell/nav-row";
import { SidebarUser } from "@/ledger/components/shell/sidebar-user";

export function SettingsSidebar() {
  return (
    <DashboardSidebar label="Settings">
      <Link
        className="flex h-10 shrink-0 items-center gap-2 px-2 font-semibold text-ink text-sm/5 tracking-heading outline-none"
        to="/"
      >
        <Icon className="text-icon" glyph={backGlyph} />
        Settings
      </Link>
      <div className="mt-2 flex flex-col gap-4.75">
        <SettingsFrame.NavGroup label="Account">
          <NavLink glyph={profileGlyph} to="/settings/profile">
            Profile
          </NavLink>
          <SidebarItem>
            <SidebarItem.Button className={NAV_ROW} disabled>
              <SidebarItem.Icon>
                <Icon glyph={notificationsGlyph} />
              </SidebarItem.Icon>
              <SidebarItem.Label>Notifications</SidebarItem.Label>
            </SidebarItem.Button>
          </SidebarItem>
        </SettingsFrame.NavGroup>
        <SettingsFrame.NavGroup label="Workspace">
          {WORKSPACE_SETTINGS.map((page) => (
            <NavLink glyph={page.glyph} key={page.to} to={page.to}>
              {page.label}
            </NavLink>
          ))}
        </SettingsFrame.NavGroup>
      </div>
      <div className="mt-auto">
        <SidebarUser />
      </div>
    </DashboardSidebar>
  );
}
