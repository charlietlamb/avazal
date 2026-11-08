import { useSidebar } from "@avazal/ui/components/ui/sidebar/sidebar-provider";
import { useChatPreferences } from "@/chat/view/use-chat-preferences";

export function useTabBarHidden() {
  const { open, isMobile } = useSidebar();
  const { showTabs } = useChatPreferences().preferences;
  return !showTabs && open && !isMobile;
}
