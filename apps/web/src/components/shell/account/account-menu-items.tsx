import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { useMetaKeyLabel } from "@avazal/ui/hooks/keyboard/use-meta-key-label";
import { keyGlyphs } from "@avazal/ui/lib/keyboard/key-glyphs";
import { MENU_HINT } from "@avazal/ui/lib/popup";
import type { ReactNode } from "react";
import {
  AccountSignOutIcon,
  AccountSlidersIcon,
} from "@/components/shell/account/account-menu-icons";
import {
  AccountSwitcher,
  type SwitcherOpenState,
} from "@/components/shell/account/account-switcher";
import { WorkspaceSwitcher } from "@/components/shell/account/workspace-switcher";
import { startSignOut } from "@/errors/show-error-toast";
import { useDeviceAccounts } from "@/lib/auth/use-device-accounts";
import { keysFor } from "@/mail/commands/keymap";
import { useOpenTab } from "@/tabs/navigation/use-open-tab";
import { isSettingsTab, settingsTab } from "@/tabs/store/tab-schema";
import { openTabs } from "@/tabs/store/tab-store";

export interface SidebarUserInfo {
  readonly email: string;
  readonly image?: string | null | undefined;
  readonly name: string;
}

export function AccountMenuItems({
  shortcuts = null,
  switcher,
  user,
}: {
  readonly shortcuts?: ReactNode;
  readonly switcher?: SwitcherOpenState;
  readonly user: SidebarUserInfo | null;
}) {
  const openTab = useOpenTab();
  const mod = useMetaKeyLabel();
  const accounts = useDeviceAccounts();
  return (
    <>
      <DropdownMenuGroup>
        <DropdownMenuItem
          onClick={() =>
            openTab(openTabs().find(isSettingsTab) ?? settingsTab("profile"))
          }
        >
          <AccountSlidersIcon />
          <span className="flex-1">Settings</span>
          <DropdownMenuShortcut>
            {keyGlyphs(keysFor("settings.open"), mod).join("")}
          </DropdownMenuShortcut>
        </DropdownMenuItem>
        {shortcuts}
        <AccountSwitcher
          accounts={accounts}
          currentEmail={user?.email ?? null}
          openState={switcher}
        />
      </DropdownMenuGroup>
      <WorkspaceSwitcher />
      <DropdownMenuSeparator />
      <DropdownMenuItem onClick={startSignOut}>
        <AccountSignOutIcon />
        <span className="shrink-0">Sign out</span>
        {user === null ? null : <span className={MENU_HINT}>{user.email}</span>}
      </DropdownMenuItem>
    </>
  );
}
