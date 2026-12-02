import { cn } from "@avazal/ui/lib/utils";
import { FileTextIcon, MagnifyingGlassIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
  conversationPanel,
  searchFor,
} from "@/chat/search/chat-search-patches";
import { LockIcon } from "@/components/chat/chat-icons";
import type { homeTab } from "@/components/chat/shell/chat-home-tab";
import { TAB_ICONS } from "@/components/chat/tabs/tab-icons";
import { AgentsIcon } from "@/components/icons/agents-icon";
import {
  CalendarIcon,
  DraftsIcon,
  InboxIcon,
  ScheduledIcon,
  SentIcon,
} from "@/components/icons/app-icons";
import { MailLink } from "@/components/mail/shell/mail-link";
import { AccountSlidersIcon } from "@/components/shell/account/account-menu-icons";
import { EnvelopeMark, HashMark } from "@/components/tabs/tab-icons";
import { ContactAvatar } from "@/contacts/contact-avatar";
import { sectionTarget } from "@/mail/inbox/section-tabs";
import { displaySubject } from "@/mail/threads/thread-row-text";
import type { TabIndicator } from "@/tabs/bar/tab-indicator";
import {
  AGENTS_HOME_LOCATION,
  CALENDAR_LOCATION,
  chatLocation,
  documentLocation,
  FILES_HOME_LOCATION,
  settingsLocation,
} from "@/tabs/store/tab-location";
import type {
  BlankTab,
  ChatTab,
  DocumentTab,
  Section,
  SettingsTab,
  ThreadTab,
} from "@/tabs/store/tab-schema";
import { showBlankTab } from "@/tabs/store/tab-store";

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
  sent: { icon: <SentIcon />, label: "Sent" },
  scheduled: { icon: <ScheduledIcon />, label: "Scheduled" },
  calendar: { icon: <CalendarIcon />, label: "Calendar" },
};

export const sectionView = (section: Section): TabView => ({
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
  const { kind } = conversationPanel(tab);
  if (kind === "canvas" || kind === "list") {
    const PanelIcon = TAB_ICONS[kind];
    return <PanelIcon />;
  }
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

export const chatView = (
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

export const threadView = (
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

export const homeView = (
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

export const blankView = ({ id, mode }: BlankTab): TabView => ({
  design: "blank-tab",
  indicator: null,
  markRead: null,
  title: mode === "run" ? "New run" : "New tab",
  mark: mode === "run" ? <AgentsIcon /> : <MagnifyingGlassIcon />,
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

export const settingsView = (tab: SettingsTab): TabView => ({
  design: "settings-tab",
  indicator: null,
  markRead: null,
  title: "Settings",
  mark: <AccountSlidersIcon />,
  link: (props) => <Link {...props} {...settingsLocation(tab)} />,
});

export const filesHomeView: TabView = {
  design: "home-tab",
  indicator: null,
  markRead: null,
  title: "Files",
  mark: <FileTextIcon />,
  link: (props) => <Link {...props} {...FILES_HOME_LOCATION} />,
};

export const agentsHomeView: TabView = {
  design: "home-tab",
  indicator: null,
  markRead: null,
  title: "Agents",
  mark: <AgentsIcon />,
  link: (props) => <Link {...props} {...AGENTS_HOME_LOCATION} />,
};

export const mailHomeView = (mailHere: boolean): TabView => ({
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

export const documentView = (tab: DocumentTab): TabView => ({
  design: "document-tab",
  indicator: null,
  markRead: null,
  title: tab.title,
  mark: <FileTextIcon />,
  link: (props) => <Link {...props} {...documentLocation(tab)} />,
});
