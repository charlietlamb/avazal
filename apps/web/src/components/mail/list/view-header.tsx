import type { Folder } from "@avazal/schema/mail/ai";
import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import {
  ClockIcon,
  type Icon,
  PaperPlaneTiltIcon,
  PencilSimpleLineIcon,
  TrayIcon,
} from "@phosphor-icons/react";
import type { ReactElement } from "react";
import { HomeHeader } from "@/components/chat/home/home-header";
import { MailboxTile } from "@/components/mail/sidebar/mailbox-tile";
import { InboxTabs } from "@/components/mail/tabs/inbox-tabs";
import { FOLDERS } from "@/mail/inbox/folders";
import {
  isTabView,
  type MailView,
  mailboxOf,
  matchView,
} from "@/mail/state/mail-view";

interface Heading {
  readonly icon: Icon | ReactElement;
  readonly title: string;
}

const FOLDER_ICONS: Record<Folder, Icon> = {
  drafts: PencilSimpleLineIcon,
  sent: PaperPlaneTiltIcon,
};

const mailboxHeading = (address: string): Heading => ({
  icon: <MailboxTile address={address} className="size-4" />,
  title: address,
});

const headingOf = (view: MailView, page: InboxPage | null): Heading => {
  const address = page?.mailboxes.find(
    (mailbox) => mailbox.id === mailboxOf(view)
  )?.email;
  if (address) {
    return mailboxHeading(address);
  }
  return matchView<Heading>(view, {
    tab: () => ({ icon: TrayIcon, title: "Inbox" }),
    folder: (folder) => ({
      icon: FOLDER_ICONS[folder],
      title: FOLDERS[folder].label,
    }),
    scheduled: () => ({ icon: ClockIcon, title: "Scheduled" }),
  });
};

export function ViewHeader({
  page,
  view,
}: {
  readonly page: InboxPage | null;
  readonly view: MailView;
}) {
  const { icon, title } = headingOf(view, page);
  const tabs =
    isTabView(view) && page?.mailboxes.length !== 0 ? (
      <InboxTabs page={page} view={view} />
    ) : undefined;
  return <HomeHeader icon={icon} tabs={tabs} title={title} />;
}
