import { useRouter } from "@tanstack/react-router";
import { patchSearch } from "@/mail/mail-navigation";
import {
  isChatHomeTab,
  isChatTab,
  isDocumentTab,
  isSectionTab,
  type OpenTab,
} from "@/tabs/tab-model";
import { chatTabSearch, tabTarget } from "@/tabs/use-open-tab";

export function useTabHref() {
  const router = useRouter();
  return (tab: OpenTab): string => {
    if (isDocumentTab(tab)) {
      return router.buildLocation({
        to: "/files",
        search: { document: tab.id },
      }).href;
    }
    if (isChatHomeTab(tab)) {
      const location = router.state.location;
      return location.pathname.endsWith("/chat") &&
        !location.search.conversation
        ? location.href
        : router.buildLocation({ to: "/chat" }).href;
    }
    if (isChatTab(tab)) {
      return router.buildLocation({ to: "/chat", search: chatTabSearch(tab) })
        .href;
    }
    if (isSectionTab(tab) && tab.id === "calendar") {
      return router.buildLocation({ to: "/calendar" }).href;
    }
    return router.buildLocation({
      to: "/",
      search: patchSearch(tabTarget(tab))({}),
    }).href;
  };
}
