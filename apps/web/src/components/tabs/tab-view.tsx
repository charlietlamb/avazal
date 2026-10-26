import { ShieldCheckIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { HashIcon, LockIcon } from "@/components/chat/chat-icons";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import { MailLink } from "@/components/mail/mail-link";
import {
  CalendarIcon,
  DraftsIcon,
  ScheduledIcon,
} from "@/components/mail/nav-icons";
import { senderName } from "@/mail/addresses";
import { sectionTarget } from "@/mail/section-tabs";
import { useContactPhotos } from "@/mail/use-contact-photos";
import {
  type ChatTab,
  isChatTab,
  isSectionTab,
  type OpenTab,
  type Section,
  type ThreadTab,
} from "@/tabs/tab-model";
import { chatTabSearch } from "@/tabs/use-open-tab";

interface TabLinkProps {
  readonly "aria-current": "page" | undefined;
  readonly children: ReactNode;
  readonly className: string;
}

export type TabIndicator =
  | { readonly kind: "count"; readonly count: number }
  | { readonly kind: "dot" };

export interface TabView {
  readonly design: string;
  readonly indicator: TabIndicator | null;
  readonly link: ((props: TabLinkProps) => ReactNode) | null;
  readonly mark: ReactNode;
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
  title: SECTIONS[section].label,
  mark: SECTIONS[section].icon,
  link:
    section === "calendar"
      ? (props) => <Link {...props} to="/calendar" />
      : (props) => <MailLink {...props} go={sectionTarget(section)} />,
});

const chatMark = (tab: ChatTab): ReactNode => {
  if (tab.glyph === "channel") {
    return <HashIcon />;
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
      size="xs"
    />
  );
};

const chatView = (tab: ChatTab): TabView => ({
  design: "chat-tab",
  indicator: null,
  title: tab.title,
  mark: chatMark(tab),
  link: (props) => <Link {...props} search={chatTabSearch(tab)} to="/chat" />,
});

const threadView = (tab: ThreadTab, photo: string | null): TabView => ({
  design: "thread-tab",
  indicator: null,
  title: tab.subject || "(no subject)",
  mark: (
    <ContactAvatar
      className="rounded-tile"
      email={tab.fromEmail}
      image={photo}
      name={senderName(tab.from, tab.fromEmail)}
      size="xs"
    />
  ),
  link: (props) => <MailLink {...props} go={{ thread: tab.id }} />,
});

export function useTabView() {
  const photos = useContactPhotos();
  return (tab: OpenTab): TabView => {
    if (isSectionTab(tab)) {
      return sectionView(tab.id);
    }
    if (isChatTab(tab)) {
      return chatView(tab);
    }
    return threadView(tab, photos.get(tab.fromEmail.toLowerCase()) ?? null);
  };
}
