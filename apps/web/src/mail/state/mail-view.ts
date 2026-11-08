import type {
  Folder,
  InboxTab,
  SmartLabel,
  SmartLabelId,
} from "@avazal/schema/mail/ai";
import { FOLDERS } from "@/mail/inbox/folders";
import { INBOX_TABS, TAB_ORDER } from "@/mail/inbox/tabs";

export interface TabView {
  readonly tab: InboxTab;
}

export interface LabelView {
  readonly label: SmartLabelId;
}

export interface FolderView {
  readonly folder: Folder;
}

export interface ScheduledView {
  readonly scheduled: true;
}

export const SCHEDULED_VIEW: ScheduledView = { scheduled: true };

export type MailView = TabView | LabelView | FolderView | ScheduledView;

export const isLabelView = (view: MailView): view is LabelView =>
  "label" in view;

const isFolderView = (view: MailView): view is FolderView => "folder" in view;

export const isTabView = (view: MailView): view is TabView => "tab" in view;

export const isInFolder = (view: MailView, folder: FolderView["folder"]) =>
  isFolderView(view) && view.folder === folder;

export const isScheduledView = (view: MailView): view is ScheduledView =>
  "scheduled" in view;

interface ViewCases<A> {
  readonly folder: (folder: Folder) => A;
  readonly label: (label: SmartLabelId) => A;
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
  if (isLabelView(view)) {
    return cases.label(view.label);
  }
  return cases.tab(view.tab);
};

export const viewLabel = (
  view: MailView,
  labels: readonly SmartLabel[]
): SmartLabel | null =>
  isLabelView(view)
    ? (labels.find((label) => label.id === view.label) ?? null)
    : null;

export const viewTitle = (view: MailView, label: SmartLabel | null) =>
  matchView(view, {
    tab: (tab) => INBOX_TABS[tab].label,
    label: () => label?.name ?? "Label",
    folder: (folder) => FOLDERS[folder].label,
    scheduled: () => "Scheduled",
  });

export const viewEmpty = (view: MailView, label: SmartLabel | null) =>
  matchView(view, {
    tab: (tab) => INBOX_TABS[tab].empty,
    label: () =>
      label ? `Nothing labeled ${label.name} yet` : "This label is gone",
    folder: (folder) => FOLDERS[folder].empty,
    scheduled: () => "Nothing scheduled",
  });

export const viewKey = (view: MailView) =>
  matchView(view, {
    tab: (tab) => `tab:${tab}`,
    label: (label) => `label:${label}`,
    folder: (folder) => `folder:${folder}`,
    scheduled: () => "scheduled",
  });

export const LISTED_VIEWS: readonly MailView[] = [
  ...TAB_ORDER.map((tab) => ({ tab })),
  { folder: "drafts" },
];
