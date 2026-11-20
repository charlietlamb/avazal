import {
  NO_SIDEBAR_THREADS,
  type SidebarRow,
} from "@avazal/schema/chat/api/read";
import type { ConversationId } from "@avazal/schema/chat/ids";
import { BellIcon, ChatsIcon } from "@phosphor-icons/react";
import {
  type ConversationTab,
  isConversationTab,
} from "@/chat/activity/activity-groups";
import type { OpenThread } from "@/chat/activity/open-thread";
import { useActivityList } from "@/chat/activity/use-activity-list";
import type { ChatData } from "@/chat/data/chat-data";
import { conversationContent } from "@/chat/messages/conversation-content";
import type { ShownActivityTab } from "@/chat/view/chat-view";
import { ActivityTabs } from "@/components/chat/activity/activity-tabs";
import { ActivityList } from "@/components/chat/activity/list/activity-list";
import { ActivityPane } from "@/components/chat/activity/list/activity-pane";
import { useActivityKeys } from "@/components/chat/activity/list/use-activity-keys";
import { CheckIcon } from "@/components/chat/chat-icons";
import { ConversationView } from "@/components/chat/conversation/conversation-view";
import { HomeBody } from "@/components/chat/home/home-body";
import { HomeHeader } from "@/components/chat/home/home-header";
import { HomeScreen } from "@/components/chat/home/home-screen";
import { ListEmpty } from "@/components/chat/home/list-empty";
import { ThreadsList } from "@/components/chat/threads/threads-list";
import { usePaneId } from "@/panes/pane-context";

const EMPTY_COPY: Record<ConversationTab, string> = {
  unread: "Unread channels, DMs, apps and thread replies show up here.",
  mentions: "Conversations where someone mentions you show up here.",
  dms: "Direct messages with something new show up here.",
  all: "Your conversations show up here.",
};

/* The tabs and list live in the sidebar (Paper "Shell · Notifications in the
   rail · list in the sidebar"); the panel shows the open conversation. A split
   pane has no sidebar, so there it keeps its own tabs and list (Paper MP8). */
export function ActivityScreen({
  data,
  requested,
  rows,
  tab,
  thread,
}: {
  readonly data: ChatData;
  readonly requested: ConversationId | undefined;
  readonly rows: readonly SidebarRow[];
  readonly tab: ShownActivityTab;
  readonly thread: OpenThread | null;
}) {
  const list = useActivityList({
    requested,
    rows,
    tab,
    threads: data.sidebar.data?.threads ?? NO_SIDEBAR_THREADS,
  });
  const actions = useActivityKeys({
    open: list.openId,
    pinned: requested !== undefined,
    rows: list.shown,
    tab,
  });
  const inPane = usePaneId() !== null;
  const open = rows.find((row) => row.conversation.id === list.openId) ?? null;
  const loading = data.sidebar.loading && rows.length === 0;
  if (!(isConversationTab(tab) || inPane)) {
    const conversation =
      thread === null
        ? null
        : (rows.find((row) => row.conversation.id === thread.conversationId)
            ?.conversation ??
          data.threads.data?.conversations.find(
            (entry) => entry.id === thread.conversationId
          ) ??
          null);
    if (thread === null || conversation === null) {
      return data.threads.loading ? null : (
        <HomeBody>
          <ListEmpty
            description="Threads you follow show up here after their next reply."
            icon={<CheckIcon />}
            title="You're all caught up"
          />
        </HomeBody>
      );
    }
    return (
      <ConversationView
        conversation={conversation}
        data={data}
        key={`${thread.conversationId}:${thread.threadId}`}
        threadId={thread.threadId}
      />
    );
  }
  if (!isConversationTab(tab)) {
    return (
      <HomeScreen>
        <HomeHeader
          icon={inPane ? BellIcon : ChatsIcon}
          tabs={
            inPane ? <ActivityTabs active={tab} countOf={list.countOf} /> : null
          }
          title={inPane ? "Notifications" : "Threads"}
        />
        <ThreadsList data={data} />
      </HomeScreen>
    );
  }
  if (inPane) {
    return (
      <HomeScreen>
        <HomeHeader
          icon={BellIcon}
          tabs={<ActivityTabs active={tab} countOf={list.countOf} />}
          title="Notifications"
        />
        <ActivityList className="pt-2.5 pr-2 pb-4 pl-4" list={list} tab={tab} />
      </HomeScreen>
    );
  }
  if (open === null) {
    return loading ? null : (
      <HomeBody>
        <ListEmpty
          description={EMPTY_COPY[tab]}
          icon={<CheckIcon />}
          title="You're all caught up"
        />
      </HomeBody>
    );
  }
  return (
    <ActivityPane
      content={conversationContent(data)}
      conversation={data.messages.data?.conversation ?? open.conversation}
      key={open.conversation.id}
      onMarkRead={actions.markRead}
      row={open}
    />
  );
}
