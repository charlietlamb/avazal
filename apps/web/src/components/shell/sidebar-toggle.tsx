import { Button } from "@avazal/ui/components/button";
import { useSidebar } from "@avazal/ui/components/ui/sidebar-provider";
import { SidebarGlyph } from "@/components/tabs/tab-icons";
import { TITLEBAR_BUTTON } from "@/components/tabs/tab-styles";

export function SidebarToggle() {
  const { open, toggleSidebar } = useSidebar();
  return (
    <Button
      aria-label="Toggle sidebar"
      aria-pressed={open}
      className={TITLEBAR_BUTTON}
      onClick={toggleSidebar}
      size="icon-sm"
      variant="ghost"
    >
      <SidebarGlyph className="size-3.75" />
    </Button>
  );
}
