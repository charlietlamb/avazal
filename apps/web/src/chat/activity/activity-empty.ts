import type { ShownActivityTab } from "@/chat/view/chat-view";

export const ACTIVITY_EMPTY: Record<
  ShownActivityTab,
  { readonly title: string; readonly description: string }
> = {
  unread: {
    title: "Nothing unread",
    description: "Mentions, DMs, threads and channels show up here.",
  },
  dms: {
    title: "No direct messages",
    description: "Your direct messages show up here.",
  },
  all: {
    title: "No conversations yet",
    description: "Your conversations show up here.",
  },
};
