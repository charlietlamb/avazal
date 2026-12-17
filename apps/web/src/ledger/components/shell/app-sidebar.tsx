import { SettingsFrame } from "@avazal/ui/components/settings-frame/settings-frame";
import { SidebarMenu } from "@avazal/ui/components/ui/sidebar/sidebar-menu";
import type { ReactNode } from "react";
import { AccountContext } from "@/ledger/api/account-context";
import type { AccountPort } from "@/ledger/api/contract/account";
import {
  BOARD_GROUPS,
  INBOX_PAGE,
  LOG_PATH,
  SETTINGS_PAGE,
  showLedgerInbox,
} from "@/ledger/components/shell/dashboard-pages";
import { DashboardSidebar } from "@/ledger/components/shell/dashboard-sidebar";
import { NavLink } from "@/ledger/components/shell/nav-link";
import { SidebarUser } from "@/ledger/components/shell/sidebar-user";
import { SidebarWorkspace } from "@/ledger/components/shell/sidebar-workspace";
import { InboxNavCount } from "@/ledger/features/inbox/inbox-nav-count";

const EXACT = { exact: true, includeSearch: false } as const;

export function AppSidebar({
  account,
  children,
}: {
  readonly account: AccountPort;
  readonly children?: ReactNode;
}) {
  return (
    <DashboardSidebar label="Dashboard">
      <AccountContext value={account}>
        <SidebarWorkspace />
      </AccountContext>
      <div className="mt-2.5 flex min-h-0 flex-1 flex-col gap-3.75 overflow-y-auto">
        {showLedgerInbox ? (
          <SidebarMenu>
            <NavLink
              glyph={INBOX_PAGE.glyph}
              to={INBOX_PAGE.to}
              trailing={<InboxNavCount />}
            >
              {INBOX_PAGE.label}
            </NavLink>
          </SidebarMenu>
        ) : null}
        {BOARD_GROUPS.map(({ label, pages }) => (
          <SettingsFrame.NavGroup key={label} label={label}>
            {pages.map((page) => (
              <NavLink
                activeOptions={page.to === LOG_PATH ? EXACT : undefined}
                glyph={page.glyph}
                key={page.to}
                to={page.to}
              >
                {page.label}
              </NavLink>
            ))}
          </SettingsFrame.NavGroup>
        ))}
        {children}
      </div>
      <SidebarMenu className="shrink-0">
        <NavLink glyph={SETTINGS_PAGE.glyph} to={SETTINGS_PAGE.to}>
          {SETTINGS_PAGE.label}
        </NavLink>
      </SidebarMenu>
      <SidebarUser />
    </DashboardSidebar>
  );
}
