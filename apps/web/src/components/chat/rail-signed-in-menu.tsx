import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { MailUiProvider } from "@/components/mail/mail-ui-provider";
import {
  AccountMenuItems,
  type SidebarUserInfo,
} from "@/components/shell/account-menu-items";
import { RailAvatar } from "@/components/shell/rail-avatar";
import { UserMenuHeader } from "@/components/shell/user-menu-header";

export function RailSignedInMenu({
  user,
}: {
  readonly user: SidebarUserInfo | null;
}) {
  return (
    <MailUiProvider>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="Account"
          className={cn("rounded-md outline-none", FOCUS_RING)}
        >
          <RailAvatar user={user} />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="w-70"
          side="right"
          sideOffset={8}
        >
          <UserMenuHeader user={user} />
          <AccountMenuItems user={user} />
        </DropdownMenuContent>
      </DropdownMenu>
    </MailUiProvider>
  );
}
