import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { useSidebar } from "@avazal/ui/components/ui/sidebar/sidebar-provider";
import { useRouter } from "@tanstack/react-router";
import { BackGlyph, ForwardGlyph } from "@/components/tabs/tab-icons";
import { useHistoryMoves } from "@/tabs/navigation/use-history-moves";

export function TitlebarNav() {
  const { history } = useRouter();
  const { open, isMobile } = useSidebar();
  const moves = useHistoryMoves();
  return (
    <div
      className="titlebar-nav flex shrink-0 items-center justify-end gap-1.5 desktop:pr-1.5"
      data-sidebar-hidden={open && !isMobile ? undefined : ""}
    >
      <IconButton
        aria-label="Back"
        disabled={!moves.back}
        look="titlebar"
        onClick={() => history.back()}
      >
        <BackGlyph />
      </IconButton>
      <IconButton
        aria-label="Forward"
        disabled={!moves.forward}
        look="titlebar"
        onClick={() => history.forward()}
      >
        <ForwardGlyph />
      </IconButton>
    </div>
  );
}
