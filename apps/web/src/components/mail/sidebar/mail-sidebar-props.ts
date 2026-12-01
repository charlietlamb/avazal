import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import type { SidebarUserInfo } from "@/components/shell/account/account-menu-items";
import {
  isInFolder,
  isScheduledView,
  isTabView,
  type MailView,
  mailboxOf,
} from "@/mail/state/mail-view";

export interface MailSidebarProps {
  readonly now: Date;
  readonly page: InboxPage | null;
  readonly scheduled: number | null;
  readonly user: SidebarUserInfo | null;
  readonly view: MailView | null;
}

export type ActiveItem =
  | "none"
  | "mail"
  | "inbox"
  | "drafts"
  | "scheduled"
  | "sent";

export const activeItem = (view: MailView | null): ActiveItem => {
  if (view === null) {
    return "none";
  }
  if (isTabView(view)) {
    return "inbox";
  }
  if (isInFolder(view, "drafts")) {
    return "drafts";
  }
  if (isInFolder(view, "sent")) {
    return "sent";
  }
  if (isScheduledView(view)) {
    return "scheduled";
  }
  return "mail";
};

const sidebarKey = ({ now, page, scheduled, view }: MailSidebarProps) =>
  JSON.stringify([
    now.getTime(),
    activeItem(view),
    view && mailboxOf(view),
    scheduled,
    page?.counts.needs_reply,
    page?.unreadCounts,
    page?.drafts,
    page?.mailboxes,
  ]);

export const sameSidebarProps = (
  previous: MailSidebarProps,
  next: MailSidebarProps
) => previous.user === next.user && sidebarKey(previous) === sidebarKey(next);
