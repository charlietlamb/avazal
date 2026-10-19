import type { SmartLabel, SmartLabelId, Tab } from "@avazal/schema/mail-ai";
import { TABS } from "@/mail/tabs";

export type MailView = { readonly tab: Tab } | { readonly label: SmartLabelId };

export const isLabelView = (
  view: MailView
): view is { readonly label: SmartLabelId } => "label" in view;

export const viewLabel = (
  view: MailView,
  labels: readonly SmartLabel[]
): SmartLabel | null =>
  isLabelView(view)
    ? (labels.find((label) => label.id === view.label) ?? null)
    : null;

export const viewTitle = (view: MailView, label: SmartLabel | null) => {
  if (!isLabelView(view)) {
    return TABS[view.tab].label;
  }
  return label?.name ?? "Label";
};

export const viewEmpty = (view: MailView, label: SmartLabel | null) => {
  if (!isLabelView(view)) {
    return TABS[view.tab].empty;
  }
  return label ? `Nothing labeled ${label.name} yet` : "This label is gone";
};
