import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { toggleCommandMenu } from "@/command-menu/command-menu-state";
import { SearchIcon } from "@/components/icons/app-icons";
import type { SidebarUserInfo } from "@/components/shell/account/account-menu-items";
import { AccountTitleMenu } from "@/components/shell/account/account-title-menu";
import { SidebarToggle } from "@/components/shell/sidebar-toggle";

export function SidebarBrandControls({
  user,
}: {
  readonly user: SidebarUserInfo | null;
}) {
  return (
    <>
      <AccountTitleMenu user={user} />
      <span className="flex shrink-0 items-center gap-0.5">
        <IconButton
          aria-label="Search and commands"
          className="text-icon"
          look="mail"
          onClick={toggleCommandMenu}
        >
          <SearchIcon />
        </IconButton>
        <SidebarToggle />
      </span>
    </>
  );
}
