import { Button } from "@avazal/ui/components/button";
import { useSidebar } from "@avazal/ui/components/ui/sidebar-provider";
import { SidebarSimpleIcon } from "@phosphor-icons/react";

export function SidebarToggle() {
  const { open, toggleSidebar } = useSidebar();
  return (
    <Button
      aria-label="Toggle sidebar"
      aria-pressed={open}
      className="text-icon"
      onClick={toggleSidebar}
      size="mail-icon"
      variant="ghost"
    >
      <SidebarSimpleIcon weight={open ? "fill" : "regular"} />
    </Button>
  );
}
