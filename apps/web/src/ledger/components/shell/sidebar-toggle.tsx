import { useSidebar } from "@avazal/ui/components/ui/sidebar/sidebar-provider";
import { IconButton } from "@/ledger/components/controls/icon-button";
import { sidebarGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";

export function SidebarToggle() {
  const { open, isMobile, openMobile, toggleSidebar } = useSidebar();
  return (
    <IconButton
      aria-label="Toggle sidebar"
      aria-pressed={isMobile ? openMobile : open}
      className="text-icon hover:text-ink"
      glyph={sidebarGlyph}
      onClick={toggleSidebar}
      size={15}
    />
  );
}
