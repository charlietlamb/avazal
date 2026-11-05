import { Button } from "@avazal/ui/components/button";
import { SearchIcon } from "@/components/icons/app-icons";
import type { SidebarUserInfo } from "@/components/shell/account-menu-items";
import { AccountTitleMenu } from "@/components/shell/account-title-menu";
import { SidebarToggle } from "@/components/shell/sidebar-toggle";
import { useRunCommand } from "@/mail/use-run-command";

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
        <Button
          aria-label="Search and commands"
          className="text-icon"
          onClick={() => run("menu.toggle")}
          size="mail-icon"
          variant="ghost"
        >
          <SearchIcon />
        </Button>
        <SidebarToggle />
      </span>
    </>
  );
}
