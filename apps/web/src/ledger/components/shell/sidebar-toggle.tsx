import { KbdChord } from "@avazal/ui/components/kbd";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";
import { useSidebar } from "@avazal/ui/components/ui/sidebar/sidebar-provider";
import { cn } from "@avazal/ui/lib/utils";
import { use } from "react";
import { IconButton } from "@/ledger/components/controls/icon-button";
import { sidebarGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { LayoutMotion } from "@/ledger/components/shell/layout-motion";

export const SIDEBAR_KEYS = "mod+b";

export function SidebarToggle({ className }: { readonly className?: string }) {
  const { open, isMobile, openMobile, toggleSidebar } = useSidebar();
  const shown = isMobile ? openMobile : open;
  const animateLayout = use(LayoutMotion);
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <IconButton
            aria-label="Toggle sidebar"
            aria-pressed={shown}
            className={cn(
              "text-icon hover:bg-alpha-4 hover:text-ink",
              className
            )}
            glyph={sidebarGlyph}
            onClick={() =>
              isMobile ? toggleSidebar() : animateLayout(toggleSidebar)
            }
            size={15}
          />
        }
      />
      <TooltipContent side="bottom">
        {shown ? "Close sidebar" : "Open sidebar"}
        <KbdChord keys={SIDEBAR_KEYS} />
      </TooltipContent>
    </Tooltip>
  );
}
