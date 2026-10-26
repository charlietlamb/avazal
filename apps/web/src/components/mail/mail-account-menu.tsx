import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { MENU_ICON } from "@avazal/ui/lib/popup";
import { KeyboardIcon } from "@phosphor-icons/react";
import {
  AccountMenuItems,
  type SidebarUserInfo,
} from "@/components/shell/account-menu-items";
import { RailAvatar } from "@/components/shell/rail-avatar";
import { UserMenuHeader } from "@/components/shell/user-menu-header";
import { useMailUiDispatch, useMailUiSelect } from "@/mail/use-mail-ui";
import { useRunCommand } from "@/mail/use-run-command";

export function MailAccountMenu({
  user,
}: {
  readonly user: SidebarUserInfo | null;
}) {
  const run = useRunCommand();
  const open = useMailUiSelect(
    (state) => state.overlay === "account" || state.overlay === "accounts"
  );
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
        className="rounded-item outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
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
            <DropdownMenuItem onClick={() => run("help.toggle")}>
              <KeyboardIcon className={MENU_ICON} />
              <span className="flex-1">Keyboard shortcuts</span>
              <DropdownMenuShortcut>?</DropdownMenuShortcut>
            </DropdownMenuItem>
          }
          user={user}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
