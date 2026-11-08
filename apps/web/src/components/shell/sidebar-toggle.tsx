import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { useSidebar } from "@avazal/ui/components/ui/sidebar/sidebar-provider";
import { SidebarGlyph } from "@/components/tabs/tab-icons";

export function SidebarToggle() {
  const { open, toggleSidebar } = useSidebar();
  return (
    <IconButton
      aria-label="Toggle sidebar"
      aria-pressed={open}
      look="titlebar"
      onClick={toggleSidebar}
    >
      <SidebarGlyph className="size-3.75" />
    </IconButton>
  );
}
