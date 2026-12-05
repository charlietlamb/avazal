import { SettingsFrame } from "@avazal/ui/components/settings-frame/settings-frame";
import { SidebarMenu } from "@avazal/ui/components/ui/sidebar/sidebar-menu";
import { showsSampleData } from "@/ledger/api/ledger";
import { avazalGlyph } from "@/ledger/components/icon/glyphs/auth-glyphs";
import {
  chainsGlyph,
  logGlyph,
  peopleGlyph,
  settingsGlyph,
  sourcesGlyph,
  triggersGlyph,
  viewGlyph,
} from "@/ledger/components/icon/glyphs/nav-glyphs";
import { DashboardSidebar } from "@/ledger/components/shell/dashboard-sidebar";
import { NavLink } from "@/ledger/components/shell/nav-link";
import { SidebarUser } from "@/ledger/components/shell/sidebar-user";
import { SidebarWorkspace } from "@/ledger/components/shell/sidebar-workspace";

const EXACT = { exact: true, includeSearch: false } as const;
const EXACT_SEARCH = { includeSearch: true, explicitUndefined: true } as const;

export function AppSidebar() {
  return (
    <DashboardSidebar label="Dashboard">
      <SidebarWorkspace />
      <SidebarMenu className="mt-2.5">
        <NavLink activeOptions={EXACT} glyph={logGlyph} to="/">
          Log
        </NavLink>
        <NavLink glyph={chainsGlyph} to="/chains">
          Chains
        </NavLink>
        <NavLink glyph={peopleGlyph} to="/people">
          People
        </NavLink>
        <NavLink glyph={triggersGlyph} to="/triggers">
          Triggers
        </NavLink>
        <NavLink glyph={sourcesGlyph} to="/sources">
          Sources
        </NavLink>
      </SidebarMenu>
      {showsSampleData && (
        <div className="mt-4.5">
          <SettingsFrame.NavGroup label="Views">
            <NavLink
              activeOptions={EXACT_SEARCH}
              className="font-normal"
              glyph={viewGlyph}
              search={{ people: ["me"] }}
              to="/"
            >
              Involving me
            </NavLink>
            <NavLink
              activeOptions={EXACT_SEARCH}
              className="font-normal"
              glyph={viewGlyph}
              search={{ sources: ["vercel"] }}
              to="/"
            >
              Deploys
            </NavLink>
            <NavLink
              activeOptions={EXACT_SEARCH}
              className="font-normal"
              glyph={viewGlyph}
              search={{ q: "Acme" }}
              to="/"
            >
              Acme
            </NavLink>
          </SettingsFrame.NavGroup>
        </div>
      )}
      <SidebarMenu className="mt-auto">
        <NavLink glyph={avazalGlyph} to="/w">
          Workspace
        </NavLink>
        <NavLink glyph={settingsGlyph} to="/settings">
          Settings
        </NavLink>
      </SidebarMenu>
      <SidebarUser />
    </DashboardSidebar>
  );
}
