import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { useMetaKeyLabel } from "@avazal/ui/hooks/use-meta-key-label";
import { cn } from "@avazal/ui/lib/utils";
import { GearSixIcon, KeyboardIcon, SignOutIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { AccountSwitcher } from "@/components/mail/account-switcher";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import {
  FLOATING_MENU,
  MENU_ICON,
  MENU_ITEM,
  MENU_SEPARATOR,
  MENU_SHORTCUT,
} from "@/components/mail/floating-menu";
import { WorkspaceSwitcher } from "@/components/mail/workspace-switcher";
import { startSignOut } from "@/errors/show-error-toast";
import { useDeviceAccounts } from "@/lib/use-device-accounts";
import { keyGlyphs, keysFor } from "@/mail/keymap";
import { useMailUiDispatch, useMailUiSelect } from "@/mail/use-mail-ui";
import { useRunCommand } from "@/mail/use-run-command";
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
  const run = useRunCommand();
  const open = useMailUiSelect(
    (state) => state.overlay === "account" || state.overlay === "accounts"
  );
  const dispatch = useMailUiDispatch();
  const accounts = useDeviceAccounts();
  const plan = useQuery(billingQuery).data?.plan?.name ?? null;
  return (
    <DropdownMenu
      onOpenChange={(next) =>
        dispatch({ type: "overlay", overlay: next ? "account" : "none" })
      }
      open={open}
    >
      <DropdownMenuTrigger
        className="relative isolate mt-auto flex shrink-0 items-center gap-2 px-4 pt-2 pb-3 text-left outline-none before:absolute before:inset-x-2 before:top-0.5 before:bottom-1.5 before:-z-10 before:rounded-sm hover:before:bg-alpha-4 focus-visible:ring-2 focus-visible:ring-ring/30 data-popup-open:before:bg-chip"
        data-active={active ? "" : undefined}
        data-design="user"
      >
        {user ? (
          <ContactAvatar
            className="rounded-item"
            email={user.email}
            image={user.image}
            name={user.name}
            owner
            size="user"
          />
        ) : (
          <span className="size-6 shrink-0 rounded-item bg-avatar-gray" />
        )}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex items-center gap-1.5">
            <span className="truncate font-medium text-ink text-label leading-4">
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
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        alignOffset={8}
        className={cn("w-71 min-w-0", FLOATING_MENU)}
        data-design="account-menu"
        side="top"
        sideOffset={6}
      >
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
          <DropdownMenuItem
            className={MENU_ITEM}
            onClick={() => run("help.toggle")}
          >
            <KeyboardIcon className={MENU_ICON} />
            <span className="flex-1">Keyboard shortcuts</span>
            <span className={MENU_SHORTCUT}>?</span>
          </DropdownMenuItem>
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
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
