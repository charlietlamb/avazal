import { Button } from "@avazal/ui/components/button";
import { useSidebar } from "@avazal/ui/components/ui/sidebar-provider";
import { cn } from "@avazal/ui/lib/utils";
import { useRouter } from "@tanstack/react-router";
import { BackGlyph, ForwardGlyph } from "@/components/tabs/tab-icons";
import { TITLEBAR_BUTTON } from "@/components/tabs/tab-styles";
import { useHistoryMoves } from "@/tabs/use-history-moves";

const NAV_BUTTON = cn(
  TITLEBAR_BUTTON,
  "disabled:text-ink-ghost disabled:opacity-100"
);

export function TitlebarNav() {
  const { history } = useRouter();
  const { open, isMobile } = useSidebar();
  const moves = useHistoryMoves();
  return (
    <div
      className="titlebar-nav flex shrink-0 items-center justify-end gap-1.5 desktop:pr-1.5"
      data-sidebar-hidden={open && !isMobile ? undefined : ""}
    >
      <Button
        aria-label="Back"
        className={NAV_BUTTON}
        disabled={!moves.back}
        onClick={() => history.back()}
        size="icon-sm"
        variant="ghost"
      >
        <BackGlyph />
      </Button>
      <Button
        aria-label="Forward"
        className={NAV_BUTTON}
        disabled={!moves.forward}
        onClick={() => history.forward()}
        size="icon-sm"
        variant="ghost"
      >
        <ForwardGlyph />
      </Button>
    </div>
  );
}
