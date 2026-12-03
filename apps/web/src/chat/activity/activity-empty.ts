import type { ShownActivityTab } from "@/chat/view/chat-view";

export const ACTIVITY_EMPTY: Record<
  ShownActivityTab,
  { readonly title: string }
> = {
  unread: {
    title: "Nothing unread",
  },
  dms: {
    title: "No direct messages",
  },
  all: {
    title: "No conversations yet",
  },
};
