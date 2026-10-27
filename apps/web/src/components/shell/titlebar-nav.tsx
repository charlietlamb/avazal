import { Button } from "@avazal/ui/components/button";
import { useSidebar } from "@avazal/ui/components/ui/sidebar-provider";
import { useRouter } from "@tanstack/react-router";
import { BackGlyph, ForwardGlyph } from "@/components/tabs/tab-icons";
import { useHistoryMoves } from "@/tabs/use-history-moves";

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
        disabled={!moves.back}
        onClick={() => history.back()}
        size="icon-sm"
        variant="titlebar"
      >
        <BackGlyph />
      </Button>
      <Button
        aria-label="Forward"
        disabled={!moves.forward}
        onClick={() => history.forward()}
        size="icon-sm"
        variant="titlebar"
      >
        <ForwardGlyph />
      </Button>
    </div>
  );
}
