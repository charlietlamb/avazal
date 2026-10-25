import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { KeyboardIcon } from "@phosphor-icons/react";
import {
  FLOATING_MENU,
  MENU_ICON,
  MENU_ITEM,
  MENU_SHORTCUT,
} from "@/components/mail/floating-menu";
import {
  AccountMenuHeader,
  AccountMenuItems,
  type SidebarUserInfo,
} from "@/components/shell/account-menu-items";
import { RailAvatar } from "@/components/shell/rail-avatar";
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
        className={cn("w-60", FLOATING_MENU)}
        data-design="account-menu"
        side="right"
        sideOffset={8}
      >
        <AccountMenuHeader user={user} />
        <AccountMenuItems
          shortcuts={
            <DropdownMenuItem
              className={MENU_ITEM}
              onClick={() => run("help.toggle")}
            >
              <KeyboardIcon className={MENU_ICON} />
              <span className="flex-1">Keyboard shortcuts</span>
              <span className={MENU_SHORTCUT}>?</span>
            </DropdownMenuItem>
          }
          user={user}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
