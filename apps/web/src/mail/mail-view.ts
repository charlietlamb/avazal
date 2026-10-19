import type {
  Folder,
  SmartLabel,
  SmartLabelId,
  Tab,
} from "@avazal/schema/mail-ai";
import { FOLDERS } from "@/mail/folders";
import { TABS } from "@/mail/tabs";

export interface TabView {
  readonly tab: Tab;
}

export interface LabelView {
  readonly label: SmartLabelId;
}

export interface FolderView {
  readonly folder: Folder;
}

export type MailView = TabView | LabelView | FolderView;

export const isLabelView = (view: MailView): view is LabelView =>
  "label" in view;

export const isFolderView = (view: MailView): view is FolderView =>
  "folder" in view;

export const isTabView = (view: MailView): view is TabView => "tab" in view;

interface ViewCases<A> {
  readonly folder: (folder: Folder) => A;
  readonly label: (label: SmartLabelId) => A;
  readonly tab: (tab: Tab) => A;
}

export const matchView = <A>(view: MailView, cases: ViewCases<A>): A => {
  if (isFolderView(view)) {
    return cases.folder(view.folder);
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
    tab: (tab) => TABS[tab].label,
    label: () => label?.name ?? "Label",
    folder: (folder) => FOLDERS[folder].label,
  });

export const viewEmpty = (view: MailView, label: SmartLabel | null) =>
  matchView(view, {
    tab: (tab) => TABS[tab].empty,
    label: () =>
      label ? `Nothing labeled ${label.name} yet` : "This label is gone",
    folder: (folder) => FOLDERS[folder].empty,
  });
