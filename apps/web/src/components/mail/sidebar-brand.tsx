import { Button } from "@avazal/ui/components/button";
import { Logo } from "@avazal/ui/components/logo";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { SidebarToggle } from "@/components/shell/sidebar-toggle";
import { useRunCommand } from "@/mail/use-run-command";

export function SidebarBrand() {
  const run = useRunCommand();
  return (
    <div className="flex h-11 shrink-0 items-center justify-between pr-0.5 pl-2">
      <Logo className="size-[18px] text-ink" />
      <span className="flex items-center gap-0.5">
        <Button
          aria-label="Search and commands"
          className="text-icon"
          onClick={() => run("menu.toggle")}
          size="mail-icon"
          variant="ghost"
        >
          <MagnifyingGlassIcon />
        </Button>
        <SidebarToggle />
      </span>
    </div>
  );
}
