import { WORKSPACE_PATHS } from "@avazal/schema/public/workspace-path";
import { useLocation } from "@tanstack/react-router";
import { useMarkConversationRead } from "@/chat/messages/use-mark-conversation-read";
import { validateChatSearch } from "@/chat/search/chat-search";
import { chatView as parseChatView } from "@/chat/view/chat-view";
import { homeTab } from "@/components/chat/shell/chat-home-tab";
import {
  agentsHomeView,
  blankView,
  chatView,
  documentView,
  filesHomeView,
  homeView,
  mailHomeView,
  sectionView,
  settingsView,
  type TabView,
  threadView,
} from "@/components/tabs/tab-views";
import { useThreadActions } from "@/mail/threads/use-thread-actions";
import { chatIndicator, unreadIndicator } from "@/tabs/bar/tab-indicator";
import { isChatPath } from "@/tabs/store/tab-location";
import {
  isAgentsHomeTab,
  isBlankTab,
  isChatHomeTab,
  isChatTab,
  isDocumentTab,
  isFilesHomeTab,
  isMailHomeTab,
  isSectionTab,
  isSettingsTab,
  isThreadTab,
  type OpenTab,
} from "@/tabs/store/tab-schema";
import { useOpenTabs } from "@/tabs/store/tab-store";
import { useChatUnread } from "@/tabs/unread/use-chat-unread";
import { useUnreadThreads } from "@/tabs/unread/use-unread-threads";

export function useTabView() {
  const location = useLocation();
  const home = homeTab(parseChatView(validateChatSearch(location.search)));
  const tabs = useOpenTabs();
  const chat = useChatUnread(
    tabs.filter(isChatTab).map((tab) => tab.workspaceId)
  );
  const unreadThreads = useUnreadThreads(
    tabs.filter(isThreadTab).map((tab) => tab.id)
  );
  const markConversationRead = useMarkConversationRead();
  const act = useThreadActions();
  return (tab: OpenTab): TabView => {
    if (isDocumentTab(tab)) {
      return documentView(tab);
    }
    if (isBlankTab(tab)) {
      return blankView(tab.id);
    }
    if (isSettingsTab(tab)) {
      return settingsView(tab);
    }
    if (isFilesHomeTab(tab)) {
      return filesHomeView;
    }
    if (isAgentsHomeTab(tab)) {
      return agentsHomeView;
    }
    if (isMailHomeTab(tab)) {
      return mailHomeView(location.pathname === WORKSPACE_PATHS.home);
    }
    if (isChatHomeTab(tab)) {
      return homeView(chat.activity, home, isChatPath(location.pathname));
    }
    if (isSectionTab(tab)) {
      return sectionView(tab.id);
    }
    if (isChatTab(tab)) {
      return chatView(
        tab,
        chatIndicator(chat.rows.get(tab.conversationId)),
        () =>
          markConversationRead({
            conversationId: tab.conversationId,
            workspaceId: tab.workspaceId,
          })
      );
    }
    return threadView(tab, unreadIndicator(unreadThreads.has(tab.id)), () =>
      act(tab.id, "markRead")
    );
  };
}
