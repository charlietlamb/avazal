import { useSidebar } from "@avazal/ui/components/ui/sidebar/sidebar-provider";
import { useShowTabs } from "@/tabs/bar/use-show-tabs";

export function useTabBarHidden() {
  const { open, isMobile } = useSidebar();
  return !useShowTabs() && open && !isMobile;
}
