import { Button } from "@avazal/ui/components/button";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { useMailUi } from "@/mail/use-mail-ui";

export function SidebarBrand() {
  const { dispatch } = useMailUi();
  return (
    <div className="flex h-11 shrink-0 items-center justify-between px-2">
      <div className="flex items-center gap-2">
        <span className="flex size-5 items-center justify-center rounded-[5px] bg-brand font-bold text-[11px] text-white leading-[14px]">
          a
        </span>
        <span className="font-medium text-[13px] text-ink leading-4">
          Avazal
        </span>
      </div>
      <Button
        aria-label="Search and commands"
        className="-mr-1.5"
        onClick={() => dispatch({ type: "overlay", overlay: "menu" })}
        size="mail-icon"
        variant="ghost"
      >
        <MagnifyingGlassIcon />
      </Button>
    </div>
  );
}
