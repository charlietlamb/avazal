import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import type { SidebarUserInfo } from "@/components/shell/account/account-menu-items";
import { inboxUnread } from "@/mail/inbox/inbox-unread";
import {
  isInFolder,
  isLabelView,
  isScheduledView,
  isTabView,
  type MailView,
} from "@/mail/state/mail-view";

export interface MailSidebarProps {
  readonly now: Date;
  readonly page: InboxPage | null;
  readonly user: SidebarUserInfo | null;
  readonly view: MailView | null;
}

type ActiveItem = "none" | "mail" | "inbox" | "drafts" | "scheduled" | "rescue";

export const activeItem = (view: MailView | null): ActiveItem => {
  if (view === null) {
    return "none";
  }
  if (isTabView(view) || isLabelView(view)) {
    return "inbox";
  }
  if (isInFolder(view, "drafts")) {
    return "drafts";
  }
  if (isScheduledView(view)) {
    return "scheduled";
  }
  return isInFolder(view, "rescue") ? "rescue" : "mail";
};

const sidebarKey = ({ now, page, view }: MailSidebarProps) =>
  JSON.stringify([
    now.getTime(),
    activeItem(view),
    page?.counts.needs_reply,
    inboxUnread(page),
    page?.drafts,
    page?.rescue,
  ]);

export const sameSidebarProps = (
  previous: MailSidebarProps,
  next: MailSidebarProps
) => previous.user === next.user && sidebarKey(previous) === sidebarKey(next);
