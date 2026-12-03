import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import {
  AccountMenuItems,
  type SidebarUserInfo,
} from "@/components/shell/account/account-menu-items";
import { UserMenuHeader } from "@/components/shell/account/user-menu-header";
import { RailAvatar } from "@/components/shell/rail/rail-avatar";

import { useMailUiDispatch, useMailUiSelect } from "@/mail/state/use-mail-ui";

export function MailAccountMenu({
  user,
}: {
  readonly user: SidebarUserInfo | null;
}) {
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
