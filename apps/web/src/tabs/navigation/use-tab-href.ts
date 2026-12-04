import { useRouter } from "@tanstack/react-router";
import { isChatPath, tabLocation } from "@/tabs/store/tab-location";
import { isChatHomeTab, type OpenTab } from "@/tabs/store/tab-schema";

export function useTabHref() {
  const router = useRouter();
  return (tab: OpenTab): string => {
    const location = tabLocation(tab);
    if (location !== null) {
      return router.buildLocation(location).href;
    }
    const current = router.state.location;
    if (isChatHomeTab(tab)) {
      return isChatPath(current.pathname) && !current.search.conversation
        ? current.href
        : router.buildLocation({ to: "/w/chat" }).href;
    }
    return current.href;
  };
}
