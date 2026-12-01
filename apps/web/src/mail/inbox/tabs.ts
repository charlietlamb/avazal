import type { InboxTab, Tab } from "@avazal/schema/mail/ai";

interface TabMeta {
  readonly empty: string;
  readonly label: string;
}

export const TAB_ORDER = [
  "needs_reply",
  "updates",
  "other",
] as const satisfies readonly Tab[];

export const DEFAULT_TAB: InboxTab = "needs_reply";

export const TABS: Record<Tab, TabMeta> = {
  needs_reply: { label: "Needs reply", empty: "Nothing needs a reply" },
  updates: { label: "Updates", empty: "No updates" },
  other: { label: "Other", empty: "Nothing else here" },
};

export const INBOX_TABS: Record<InboxTab, TabMeta> = {
  all: { label: "Inbox", empty: "Nothing in your inbox" },
  ...TABS,
};
