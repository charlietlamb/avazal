import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { useMetaKeyLabel } from "@avazal/ui/hooks/keyboard/use-meta-key-label";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { MENU_ICON } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { KeyboardIcon } from "@phosphor-icons/react";
import { useNavigate } from "@tanstack/react-router";
import {
  AccountMenuItems,
  type SidebarUserInfo,
} from "@/components/shell/account/account-menu-items";
import { UserMenuHeader } from "@/components/shell/account/user-menu-header";
import { RailAvatar } from "@/components/shell/rail/rail-avatar";
import { hintOf } from "@/keyboard/keyboard-store";

import { useMailUiDispatch, useMailUiSelect } from "@/mail/state/use-mail-ui";

export function MailAccountMenu({
  user,
}: {
  readonly user: SidebarUserInfo | null;
}) {
  const mod = useMetaKeyLabel();
  const navigate = useNavigate();
  const open = useMailUiSelect(
    (state) => state.overlay === "account" || state.overlay === "accounts"
  );
  const switcherOpen = useMailUiSelect((state) => state.overlay === "accounts");
  const dispatch = useMailUiDispatch();
  return (
    <DropdownMenu
      onOpenChange={(next) =>
        dispatch({ type: "overlay", overlay: next ? "account" : "none" })
      }
      open={open}
    >
      <DropdownMenuTrigger
        aria-label="Account"
        className={cn("rounded-item outline-none", FOCUS_RING)}
        data-account={user?.email}
        data-design="user"
      >
        <RailAvatar user={user} />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-70"
        data-design="account-menu"
        side="right"
        sideOffset={8}
      >
        <UserMenuHeader user={user} />
        <AccountMenuItems
          shortcuts={
            <DropdownMenuItem
              onClick={() => {
                navigate({ to: "/settings/keyboard" }).catch(() => undefined);
              }}
            >
              <KeyboardIcon className={MENU_ICON} />
              <span className="flex-1">Keyboard shortcuts</span>
              <DropdownMenuShortcut>
                {hintOf("help.toggle", mod)}
              </DropdownMenuShortcut>
            </DropdownMenuItem>
          }
          switcher={{
            open: switcherOpen,
            onOpenChange: (next) =>
              dispatch({
                type: "overlay",
                overlay: next ? "accounts" : "account",
              }),
          }}
          user={user}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
