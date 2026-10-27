import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
} from "@avazal/ui/components/dropdown-menu";
import { useMetaKeyLabel } from "@avazal/ui/hooks/use-meta-key-label";
import { keyGlyphs } from "@avazal/ui/lib/key-glyphs";
import { MENU_HINT } from "@avazal/ui/lib/popup";
import { useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { AccountSwitcher } from "@/components/mail/account-switcher";
import { WorkspaceSwitcher } from "@/components/mail/workspace-switcher";
import {
  AccountSignOutIcon,
  AccountSlidersIcon,
} from "@/components/shell/account-menu-icons";
import { startSignOut } from "@/errors/show-error-toast";
import { useDeviceAccounts } from "@/lib/use-device-accounts";
import { keysFor } from "@/mail/keymap";

export interface SidebarUserInfo {
  readonly email: string;
  readonly image?: string | null | undefined;
  readonly name: string;
}

export function AccountMenuItems({
  shortcuts = null,
  preferences,
  user,
}: {
  readonly shortcuts?: ReactNode;
  readonly preferences?: { readonly label: string; readonly open: () => void };
  readonly user: SidebarUserInfo | null;
}) {
  const navigate = useNavigate();
  const mod = useMetaKeyLabel();
  const accounts = useDeviceAccounts();
  return (
    <>
      <DropdownMenuGroup>
        <DropdownMenuItem
          onClick={preferences?.open ?? (() => navigate({ to: "/settings" }))}
        >
          <AccountSlidersIcon />
          <span className="flex-1">{preferences?.label ?? "Preferences"}</span>
          <DropdownMenuShortcut>
            {keyGlyphs(keysFor("settings.open"), mod).join("")}
          </DropdownMenuShortcut>
        </DropdownMenuItem>
        {shortcuts}
        <AccountSwitcher
          accounts={accounts}
          currentEmail={user?.email ?? null}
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
