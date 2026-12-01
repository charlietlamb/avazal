import { useSidebar } from "@avazal/ui/components/ui/sidebar/sidebar-provider";
import { desktop } from "@/lib/desktop/desktop";
import { useShowTabs } from "@/tabs/bar/use-show-tabs";

export function useTabBarHidden() {
  const { open, isMobile } = useSidebar();
  return !(useShowTabs() || isMobile) && (open || desktop === null);
}
