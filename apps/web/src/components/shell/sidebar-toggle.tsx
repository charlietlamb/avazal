import { Button } from "@avazal/ui/components/button";
import { useSidebar } from "@avazal/ui/components/ui/sidebar-provider";
import { SidebarIcon } from "@/components/mail/nav-icons";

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
      <SidebarIcon />
    </Button>
  );
}
