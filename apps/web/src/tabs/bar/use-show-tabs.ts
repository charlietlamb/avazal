import { useChatPreferences } from "@/chat/view/use-chat-preferences";
import { desktop } from "@/lib/desktop/desktop";

export const tabsAvailable =
  desktop !== null || import.meta.env.VITE_WEB_TABS === "true";

export function useShowTabs() {
  const { showTabs } = useChatPreferences().preferences;
  return tabsAvailable && showTabs;
}
