import type { InboxTab, StoredTab, Tab } from "@avazal/schema/mail-ai";

interface TabMeta {
  readonly dot: string;
  readonly empty: string;
  readonly label: string;
}

export const TAB_ORDER = [
  "needs_reply",
  "waiting",
  "updates",
  "other",
] as const satisfies readonly Tab[];

export const MOVE_TARGETS = [
  "needs_reply",
  "updates",
  "other",
] as const satisfies readonly StoredTab[];

export const DEFAULT_TAB: InboxTab = "all";

export const TABS: Record<Tab, TabMeta> = {
  needs_reply: {
    label: "Needs reply",
    dot: "bg-tab-needs-reply",
    empty: "Nothing needs a reply",
  },
  waiting: {
    label: "Waiting",
    dot: "bg-tab-waiting",
    empty: "Not waiting on anyone",
  },
  updates: { label: "Updates", dot: "bg-tab-updates", empty: "No updates" },
  other: { label: "Other", dot: "bg-tab-other", empty: "Nothing else here" },
};

export const INBOX_TABS: Record<InboxTab, TabMeta> = {
  all: { label: "Inbox", dot: "", empty: "Nothing in your inbox" },
  ...TABS,
};
