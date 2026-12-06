import { SettingsFrame } from "@avazal/ui/components/settings-frame/settings-frame";
import { SidebarMenu } from "@avazal/ui/components/ui/sidebar/sidebar-menu";
import { AccountContext } from "@/ledger/api/account-context";
import type { AccountPort } from "@/ledger/api/contract/account";
import { showsSampleData } from "@/ledger/api/ledger";
import { avazalGlyph } from "@/ledger/components/icon/glyphs/auth-glyphs";
import {
  settingsGlyph,
  viewGlyph,
} from "@/ledger/components/icon/glyphs/nav-glyphs";
import { BOARDS } from "@/ledger/components/shell/dashboard-pages";
import { DashboardSidebar } from "@/ledger/components/shell/dashboard-sidebar";
import { NavLink } from "@/ledger/components/shell/nav-link";
import { SidebarUser } from "@/ledger/components/shell/sidebar-user";
import { SidebarWorkspace } from "@/ledger/components/shell/sidebar-workspace";
import { InboxNavCount } from "@/ledger/features/inbox/inbox-nav-count";

const EXACT = { exact: true, includeSearch: false } as const;
const EXACT_SEARCH = { includeSearch: true, explicitUndefined: true } as const;

export function AppSidebar({ account }: { readonly account: AccountPort }) {
  return (
    <DashboardSidebar label="Dashboard">
      <AccountContext value={account}>
        <SidebarWorkspace />
      </AccountContext>
      <SidebarMenu className="mt-2.5">
        {BOARDS.map((board) => (
          <NavLink
            activeOptions={board.to === "/" ? EXACT : undefined}
            glyph={board.glyph}
            key={board.to}
            to={board.to}
            trailing={board.to === "/inbox" ? <InboxNavCount /> : null}
          >
            {board.label}
          </NavLink>
        ))}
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
