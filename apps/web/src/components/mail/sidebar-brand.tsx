import { Button } from "@avazal/ui/components/button";
import { Logo } from "@avazal/ui/components/logo";
import { SearchIcon } from "@/components/mail/nav-icons";
import { SidebarToggle } from "@/components/shell/sidebar-toggle";
import { useRunCommand } from "@/mail/use-run-command";

export function SidebarBrand() {
  const run = useRunCommand();
  return (
    <div
      className="titlebar flex h-9 shrink-0 items-center justify-between pr-2 desktop:pl-20 pl-3"
      data-design="sidebar-top"
    >
      <Logo className="size-4.5 text-ink" />
      <span className="flex items-center gap-0.5">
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
    </div>
  );
}
