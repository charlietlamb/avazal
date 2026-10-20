import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { useMetaKeyLabel } from "@avazal/ui/hooks/use-meta-key-label";
import {
  CaretUpDownIcon,
  GearSixIcon,
  SignOutIcon,
} from "@phosphor-icons/react";
import { useNavigate } from "@tanstack/react-router";
import { AccountSwitcher } from "@/components/mail/account-switcher";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import { WorkspaceSwitcher } from "@/components/mail/workspace-switcher";
import { startSignOut, startSignOutAll } from "@/errors/show-error-toast";
import { useDeviceAccounts } from "@/lib/use-device-accounts";
import { keyGlyphs, keysFor } from "@/mail/keymap";

export interface SidebarUserInfo {
  readonly email: string;
  readonly image?: string | null | undefined;
  readonly name: string;
}

export function SidebarUser({
  active = false,
  user,
}: {
  readonly active?: boolean;
  readonly user: SidebarUserInfo | null;
}) {
  const navigate = useNavigate();
  const mod = useMetaKeyLabel();
  const accounts = useDeviceAccounts();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="mt-auto flex h-9 shrink-0 items-center gap-[9px] rounded-sm px-2 text-left text-[13px] text-ink-secondary leading-4 outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring/30 data-active:bg-sidebar-accent data-popup-open:bg-sidebar-accent"
        data-active={active ? "" : undefined}
      >
        {user ? (
          <ContactAvatar
            email={user.email}
            image={user.image}
            name={user.name}
            owner
          />
        ) : (
          <span className="size-5 shrink-0 rounded-full bg-avatar-gray" />
        )}
        <span className="flex-1 truncate">{user?.name || "Account"}</span>
        <CaretUpDownIcon className="size-3.5 shrink-0 text-ink-faint" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60" side="top">
        {user ? (
          <div className="flex flex-col gap-0.5 px-2 pt-1.5 pb-2">
            <span className="truncate font-medium text-[13px] text-ink leading-4">
              {user.name}
            </span>
            <span className="truncate text-ink-faint text-xs leading-4">
              {user.email}
            </span>
          </div>
        ) : null}
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={() => navigate({ to: "/settings" })}>
            <GearSixIcon />
            Settings
            <DropdownMenuShortcut>
              {keyGlyphs(keysFor("settings.open"), mod).join("")}
            </DropdownMenuShortcut>
          </DropdownMenuItem>
          <AccountSwitcher accounts={accounts} />
        </DropdownMenuGroup>
        <WorkspaceSwitcher />
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={startSignOut}>
          <SignOutIcon />
          Sign out
        </DropdownMenuItem>
        {accounts.length > 1 ? (
          <DropdownMenuItem onClick={startSignOutAll}>
            <SignOutIcon className="invisible" />
            Sign out of all accounts
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
