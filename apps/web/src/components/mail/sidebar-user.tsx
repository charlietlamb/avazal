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
import { MENU_NOTE } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { GearSixIcon, SignOutIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { AccountSwitcher } from "@/components/mail/account-switcher";
import { ContactAvatar } from "@/components/mail/contact-avatar";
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
  const plan = useQuery(billingQuery).data?.plan?.name ?? null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="mt-auto flex shrink-0 items-center gap-2 px-4 pt-2 pb-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
        data-active={active ? "" : undefined}
        data-design="user"
      >
        {user ? (
          <ContactAvatar
            className="rounded-[5px]"
            email={user.email}
            image={user.image}
            name={user.name}
            owner
            size="user"
          />
        ) : (
          <span className="size-6 shrink-0 rounded-[5px] bg-avatar-gray" />
        )}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex items-center gap-1.5">
            <span className="truncate font-medium text-[13px] text-ink leading-4">
              {user?.name || "Account"}
            </span>
            {plan ? (
              <span className="flex h-4 items-center rounded-[3px] bg-selected px-[5px] text-[11px] text-ink-muted leading-[14px]">
                {plan}
              </span>
            ) : null}
          </span>
          {user ? (
            <span className="truncate text-ink-faint text-xs leading-4">
              {user.email}
            </span>
          ) : null}
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="w-(--anchor-width)"
        side="top"
      >
        {user ? (
          <p className={cn(MENU_NOTE, "truncate")}>{user.email}</p>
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
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
