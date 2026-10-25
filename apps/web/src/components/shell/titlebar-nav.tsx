import { Button } from "@avazal/ui/components/button";
import { useSidebar } from "@avazal/ui/components/ui/sidebar-provider";
import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import { useRouter } from "@tanstack/react-router";

export function TitlebarNav() {
  const { history } = useRouter();
  const { open, isMobile } = useSidebar();
  return (
    <div
      className="titlebar-nav desktop:flex hidden shrink-0 items-center justify-end gap-0.5 pr-2"
      data-sidebar-hidden={open && !isMobile ? undefined : ""}
    >
      <Button
        aria-label="Back"
        className="text-ink-faint"
        onClick={() => history.back()}
        size="mail-icon"
        variant="ghost"
      >
        <CaretLeftIcon />
      </Button>
      <Button
        aria-label="Forward"
        className="text-ink-faint"
        onClick={() => history.forward()}
        size="mail-icon"
        variant="ghost"
      >
        <CaretRightIcon />
      </Button>
    </div>
  );
}
