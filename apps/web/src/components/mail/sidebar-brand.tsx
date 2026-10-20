import { Button } from "@avazal/ui/components/button";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { useRunCommand } from "@/mail/use-run-command";

export function SidebarBrand() {
  const run = useRunCommand();
  return (
    <div className="flex h-11 shrink-0 items-center justify-between pr-0.5 pl-2">
      <span className="flex items-center gap-2">
        <span className="flex size-5 items-center justify-center rounded-sm bg-brand font-bold text-[11px] text-primary-foreground leading-[14px]">
          a
        </span>
        <span className="font-medium text-[13px] text-ink leading-4">
          Avazal
        </span>
      </span>
      <Button
        aria-label="Search and commands"
        onClick={() => run("menu.toggle")}
        size="mail-icon"
        variant="ghost"
      >
        <MagnifyingGlassIcon />
      </Button>
    </div>
  );
}
