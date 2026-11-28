import type { SidebarPage, ThreadsPage } from "@avazal/schema/chat/api/read";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import {
  type ActivityGroup,
  type ActivityItem,
  activityGroups,
  conversationGroups,
  FOLDED_BY_DEFAULT,
  shownItems,
} from "@/chat/activity/activity-groups";
import { type OpenThread, unreadThreads } from "@/chat/activity/open-thread";
import { membersById } from "@/chat/directory/chat-directory";
import { threadRows } from "@/chat/messages/thread-rows";
import type { ChatView } from "@/chat/view/chat-view";

export interface ActivityOpen {
  readonly conversationId: ConversationId;
  readonly threadId?: ExternalId;
}

export const itemOpen = (item: ActivityItem): ActivityOpen =>
  item.kind === "thread"
    ? item.row.thread
    : { conversationId: item.row.conversation.id };

export const openKey = (open: ActivityOpen | null) =>
  open?.threadId ?? open?.conversationId ?? null;

export const openedThread = (open: ActivityOpen | null): OpenThread | null =>
  open?.threadId === undefined
    ? null
    : { conversationId: open.conversationId, threadId: open.threadId };

export const requestedOpen = (view: ChatView): ActivityOpen | undefined =>
  view.kind === "activity" && view.conversationId !== undefined
    ? {
        conversationId: view.conversationId,
        ...(view.threadId === undefined ? {} : { threadId: view.threadId }),
      }
    : undefined;

// The recently read conversations are there to jump back to, never auto-opened.
export const firstOpen = (
  groups: readonly ActivityGroup[]
): ActivityOpen | null => {
  const item = shownItems(
    groups.filter((group) => group.kind !== "recent"),
    FOLDED_BY_DEFAULT
  )[0];
  return item === undefined ? null : itemOpen(item);
};

export const activityOpen = (
  view: ChatView,
  sidebar: Pick<SidebarPage, "members" | "rows"> | null | undefined,
  threads: ThreadsPage | null | undefined
): ActivityOpen | null => {
  if (view.kind !== "activity") {
    return null;
  }
  const requested = requestedOpen(view);
  if (requested !== undefined) {
    return requested;
  }
  const rows = sidebar?.rows ?? [];
  const members = membersById(sidebar?.members ?? []);
  return firstOpen(
    activityGroups({
      conversations: conversationGroups(view.tab, rows, members),
      members,
      rows,
      tab: view.tab,
      threads: threads ? threadRows(unreadThreads(threads, null, null)) : [],
    })
  );
};

// What the panel loads: the open conversation and thread, on any view.
export const viewTarget = (
  view: ChatView,
  sidebar: Pick<SidebarPage, "members" | "rows"> | null | undefined,
  threads: ThreadsPage | null | undefined
) => {
  if (view.kind === "conversation") {
    return { conversationId: view.conversationId, threadId: view.threadId };
  }
  const open = activityOpen(view, sidebar, threads);
  return {
    conversationId: open?.conversationId ?? null,
    threadId: open?.threadId ?? null,
  };
};
