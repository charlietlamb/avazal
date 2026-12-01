import type { Folder, InboxTab } from "@avazal/schema/mail/ai";
import { FOLDERS } from "@/mail/inbox/folders";
import { INBOX_TABS, TAB_ORDER } from "@/mail/inbox/tabs";

export interface TabView {
  readonly mailbox?: string;
  readonly tab: InboxTab;
}

export interface FolderView {
  readonly folder: Folder;
}

export interface ScheduledView {
  readonly scheduled: true;
}

export const SCHEDULED_VIEW: ScheduledView = { scheduled: true };

export type MailView = TabView | FolderView | ScheduledView;

const isFolderView = (view: MailView): view is FolderView => "folder" in view;

export const isTabView = (view: MailView): view is TabView => "tab" in view;

export const isInFolder = (view: MailView, folder: FolderView["folder"]) =>
  isFolderView(view) && view.folder === folder;

export const isScheduledView = (view: MailView): view is ScheduledView =>
  "scheduled" in view;

interface ViewCases<A> {
  readonly folder: (folder: Folder) => A;
  readonly scheduled: () => A;
  readonly tab: (tab: InboxTab) => A;
}

export const matchView = <A>(view: MailView, cases: ViewCases<A>): A => {
  if (isFolderView(view)) {
    return cases.folder(view.folder);
  }
  if (isScheduledView(view)) {
    return cases.scheduled();
  }
  return cases.tab(view.tab);
};

export const viewTitle = (view: MailView) =>
  matchView(view, {
    tab: (tab) => INBOX_TABS[tab].label,
    folder: (folder) => FOLDERS[folder].label,
    scheduled: () => "Scheduled",
  });

export const viewEmpty = (view: MailView) =>
  matchView(view, {
    tab: (tab) => INBOX_TABS[tab].empty,
    folder: (folder) => FOLDERS[folder].empty,
    scheduled: () => "Nothing scheduled",
  });

export const mailboxOf = (view: MailView) =>
  isTabView(view) ? view.mailbox : undefined;

const baseKey = (view: MailView) =>
  matchView(view, {
    tab: (tab) => `tab:${tab}`,
    folder: (folder) => `folder:${folder}`,
    scheduled: () => "scheduled",
  });

export const viewKey = (view: MailView) => {
  const mailbox = mailboxOf(view);
  return mailbox === undefined ? baseKey(view) : `${baseKey(view)}:${mailbox}`;
};

export const LISTED_VIEWS: readonly MailView[] = [
  ...TAB_ORDER.map((tab) => ({ tab })),
  { folder: "drafts" },
  { folder: "sent" },
];
