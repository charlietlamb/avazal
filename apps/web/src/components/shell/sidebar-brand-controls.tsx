import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { SearchIcon } from "@/components/icons/app-icons";
import type { SidebarUserInfo } from "@/components/shell/account/account-menu-items";
import { AccountTitleMenu } from "@/components/shell/account/account-title-menu";
import { SidebarToggle } from "@/components/shell/sidebar-toggle";
import { useRunCommand } from "@/mail/commands/use-run-command";

export function SidebarBrandControls({
  user,
}: {
  readonly user: SidebarUserInfo | null;
}) {
  const run = useRunCommand();
  return (
    <>
      <AccountTitleMenu user={user} />
      <span className="flex shrink-0 items-center gap-0.5">
        <IconButton
          aria-label="Search and commands"
          className="text-icon"
          look="mail"
          onClick={() => run("menu.toggle")}
        >
          <SearchIcon />
        </IconButton>
        <SidebarToggle />
      </span>
    </>
  );
}
