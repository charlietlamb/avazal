import { Button } from "@avazal/ui/components/button";
import { useSidebar } from "@avazal/ui/components/ui/sidebar-provider";
import { SidebarGlyph } from "@/components/tabs/tab-icons";

export function SidebarToggle() {
  const { open, toggleSidebar } = useSidebar();
  return (
    <Button
      aria-label="Toggle sidebar"
      aria-pressed={open}
      onClick={toggleSidebar}
      size="icon-sm"
      variant="titlebar"
    >
      <SidebarGlyph className="size-3.75" />
    </Button>
  );
}
