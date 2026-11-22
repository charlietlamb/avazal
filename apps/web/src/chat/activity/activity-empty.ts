import type { ShownActivityTab } from "@/chat/view/chat-view";

export const ACTIVITY_EMPTY: Record<
  ShownActivityTab,
  { readonly title: string; readonly description: string }
> = {
  unread: {
    title: "Nothing unread",
    description: "Unread channels, DMs, apps and thread replies show up here.",
  },
  mentions: {
    title: "No mentions",
    description: "Conversations where someone mentions you show up here.",
  },
  dms: {
    title: "No unread DMs",
    description: "Direct messages with something new show up here.",
  },
  threads: {
    title: "No unread threads",
    description: "Followed threads show up here after their next reply.",
  },
  all: {
    title: "No conversations yet",
    description: "Your conversations show up here.",
  },
};
