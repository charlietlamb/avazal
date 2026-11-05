import { cn } from "@avazal/ui/lib/utils";
import {
  FileTextIcon,
  MagnifyingGlassIcon,
  ShieldCheckIcon,
} from "@phosphor-icons/react";
import { Link, useLocation } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { validateChatSearch } from "@/chat/chat-search";
import { searchFor } from "@/chat/chat-search-patches";
import { chatView as parseChatView } from "@/chat/chat-view";
import { useMarkConversationRead } from "@/chat/use-mark-conversation-read";
import { homeTab } from "@/components/chat/chat-home-tab";
import { LockIcon } from "@/components/chat/chat-icons";
import {
  CalendarIcon,
  DraftsIcon,
  InboxIcon,
  ScheduledIcon,
} from "@/components/icons/app-icons";
import { MailLink } from "@/components/mail/mail-link";
import { AccountSlidersIcon } from "@/components/shell/account-menu-icons";
import { EnvelopeMark, HashMark } from "@/components/tabs/tab-icons";
import { ContactAvatar } from "@/contacts/contact-avatar";
import { sectionTarget } from "@/mail/section-tabs";
import { displaySubject } from "@/mail/thread-row-text";
import { useThreadActions } from "@/mail/use-thread-actions";
import type { TabIndicator } from "@/tabs/tab-indicator";
import { chatIndicator, unreadIndicator } from "@/tabs/tab-indicator";
import {
  CALENDAR_LOCATION,
  chatLocation,
  documentLocation,
  FILES_HOME_LOCATION,
  isChatPath,
  settingsLocation,
} from "@/tabs/tab-location";
import {
  type ChatTab,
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
  type Section,
  type SettingsTab,
  type ThreadTab,
} from "@/tabs/tab-model";
import { showBlankTab, useOpenTabs } from "@/tabs/tab-store";
import { useChatUnread } from "@/tabs/use-chat-unread";
import { useUnreadThreads } from "@/tabs/use-unread-threads";

interface TabLinkProps {
  readonly "aria-current": "page" | undefined;
  readonly children: ReactNode;
  readonly className: string;
  readonly "data-tab-link": true;
}

export interface TabView {
  readonly design: string;
  readonly indicator: TabIndicator | null;
  readonly link: ((props: TabLinkProps) => ReactNode) | null;
  readonly mark: ReactNode;
  readonly markRead: (() => void) | null;
  readonly title: string;
}

const SECTIONS: Record<
  Section,
  { readonly icon: ReactNode; readonly label: string }
> = {
  drafts: { icon: <DraftsIcon />, label: "Drafts" },
  scheduled: { icon: <ScheduledIcon />, label: "Scheduled" },
  rescue: {
    icon: <ShieldCheckIcon weight="fill" />,
    label: "Possibly not spam",
  },
  calendar: { icon: <CalendarIcon />, label: "Calendar" },
};

const sectionView = (section: Section): TabView => ({
  design: "section-tab",
  indicator: null,
  markRead: null,
  title: SECTIONS[section].label,
  mark: SECTIONS[section].icon,
  link:
    section === "calendar"
      ? (props) => <Link {...props} {...CALENDAR_LOCATION} />
      : (props) => <MailLink {...props} go={sectionTarget(section)} />,
});

const chatMark = (tab: ChatTab): ReactNode => {
  if (tab.glyph === "channel") {
    return <HashMark />;
  }
  if (tab.glyph === "private") {
    return <LockIcon />;
  }
  return (
    <ContactAvatar
      className="rounded-tile"
      email={tab.title}
      image={tab.image}
      name={tab.title}
      size={16}
    />
  );
};

const withRead = (indicator: TabIndicator | null, markRead: () => void) => ({
  indicator,
  markRead: indicator === null ? null : markRead,
});

const chatView = (
  tab: ChatTab,
  indicator: TabIndicator | null,
  markRead: () => void
): TabView => ({
  design: "chat-tab",
  ...withRead(indicator, markRead),
  title: tab.title,
  mark: chatMark(tab),
  link: (props) => <Link {...props} {...chatLocation(tab)} />,
});

const threadView = (
  tab: ThreadTab,
  indicator: TabIndicator | null,
  markRead: () => void
): TabView => ({
  design: "thread-tab",
  ...withRead(indicator, markRead),
  title: displaySubject(tab.subject),
  mark: <EnvelopeMark />,
  link: (props) => <MailLink {...props} go={{ thread: tab.id }} />,
});

const homeView = (
  indicator: TabIndicator | null,
  home: ReturnType<typeof homeTab>,
  chatHere: boolean
): TabView => ({
  design: "home-tab",
  indicator,
  markRead: null,
  title: home.label,
  mark: home.icon,
  link: (props) => (
    <Link
      {...props}
      search={searchFor(home.to)}
      to={chatHere ? "." : "/chat"}
    />
  ),
});

const blankView = (id: string): TabView => ({
  design: "blank-tab",
  indicator: null,
  markRead: null,
  title: "New tab",
  mark: <MagnifyingGlassIcon />,
  link: ({ children, className, ...props }) => (
    <button
      {...props}
      className={cn(className, "text-left")}
      onClick={() => showBlankTab(id)}
      type="button"
    >
      {children}
    </button>
  ),
});

const settingsView = (tab: SettingsTab): TabView => ({
  design: "settings-tab",
  indicator: null,
  markRead: null,
  title: "Settings",
  mark: <AccountSlidersIcon />,
  link: (props) => <Link {...props} {...settingsLocation(tab)} />,
});

const filesHomeView: TabView = {
  design: "home-tab",
  indicator: null,
  markRead: null,
  title: "Files",
  mark: <FileTextIcon />,
  link: (props) => <Link {...props} {...FILES_HOME_LOCATION} />,
};

const mailHomeView = (mailHere: boolean): TabView => ({
  design: "home-tab",
  indicator: null,
  markRead: null,
  title: "Inbox",
  mark: <InboxIcon />,
  link: (props) => (
    <MailLink
      {...props}
      go={mailHere ? { thread: undefined } : { tab: "all" }}
    />
  ),
});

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
      return {
        design: "document-tab",
        indicator: null,
        markRead: null,
        title: tab.title,
        mark: <FileTextIcon />,
        link: (props) => <Link {...props} {...documentLocation(tab)} />,
      };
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
    if (isMailHomeTab(tab)) {
      return mailHomeView(location.pathname === "/");
    }
    if (isChatHomeTab(tab)) {
      return homeView(chat.activity, home, isChatPath(location.pathname));
    }
    if (isSectionTab(tab)) {
      return sectionView(tab.id);
    }
    if (isChatTab(tab)) {
      return chatView(tab, chatIndicator(chat.rows.get(tab.id)), () =>
        markConversationRead({
          conversationId: tab.id,
          workspaceId: tab.workspaceId,
        })
      );
    }
    return threadView(tab, unreadIndicator(unreadThreads.has(tab.id)), () =>
      act(tab.id, "markRead")
    );
  };
}
