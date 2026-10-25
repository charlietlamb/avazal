import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@avazal/ui/components/dropdown-menu";
import { useMetaKeyLabel } from "@avazal/ui/hooks/use-meta-key-label";
import { GearSixIcon, SignOutIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { AccountSwitcher } from "@/components/mail/account-switcher";
import {
  MENU_ICON,
  MENU_ITEM,
  MENU_SEPARATOR,
  MENU_SHORTCUT,
} from "@/components/mail/floating-menu";
import { WorkspaceSwitcher } from "@/components/mail/workspace-switcher";
import { startSignOut } from "@/errors/show-error-toast";
import { useDeviceAccounts } from "@/lib/use-device-accounts";
import { keyGlyphs, keysFor } from "@/mail/keymap";
import { billingQuery } from "@/settings/settings-queries";

export interface SidebarUserInfo {
  readonly email: string;
  readonly image?: string | null | undefined;
  readonly name: string;
}

export function AccountMenuHeader({
  user,
}: {
  readonly user: SidebarUserInfo | null;
}) {
  const plan = useQuery(billingQuery).data?.plan?.name ?? null;
  return (
    <div className="flex min-w-0 flex-col gap-0.5 px-2 pt-1.5 pb-2">
      <span className="flex items-center gap-1.5">
        <span className="truncate font-semibold text-ink text-label leading-4">
          {user?.name || "Account"}
        </span>
        {plan ? (
          <span className="flex h-4 items-center rounded-xs bg-selected px-1.25 text-2xs text-ink-muted leading-3.5">
            {plan}
          </span>
        ) : null}
      </span>
      <span className="h-4 truncate text-ink-faint text-xs leading-4">
        {user?.email}
      </span>
    </div>
  );
}

export function AccountMenuItems({
  shortcuts = null,
  user,
}: {
  readonly shortcuts?: ReactNode;
  readonly user: SidebarUserInfo | null;
}) {
  const navigate = useNavigate();
  const mod = useMetaKeyLabel();
  const accounts = useDeviceAccounts();
  return (
    <>
      <DropdownMenuGroup>
        <DropdownMenuItem
          className={MENU_ITEM}
          onClick={() => navigate({ to: "/settings" })}
        >
          <GearSixIcon className={MENU_ICON} />
          <span className="flex-1">Settings</span>
          <span className={MENU_SHORTCUT}>
            {keyGlyphs(keysFor("settings.open"), mod).join("")}
          </span>
        </DropdownMenuItem>
        {shortcuts}
        <AccountSwitcher
          accounts={accounts}
          currentEmail={user?.email ?? null}
        />
      </DropdownMenuGroup>
      <WorkspaceSwitcher />
      <DropdownMenuSeparator className={MENU_SEPARATOR} />
      <DropdownMenuItem className={MENU_ITEM} onClick={startSignOut}>
        <SignOutIcon className={MENU_ICON} />
        Sign out
      </DropdownMenuItem>
    </>
  );
}
