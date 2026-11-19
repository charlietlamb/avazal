import {
  NO_SIDEBAR_THREADS,
  type SidebarRow,
} from "@avazal/schema/chat/api/read";
import type { ConversationId } from "@avazal/schema/chat/ids";
import { BellIcon, ChecksIcon } from "@phosphor-icons/react";
import { useState } from "react";
import {
  type ActivityGroupKind,
  activityGroups,
  type ConversationTab,
  FOLDED_BY_DEFAULT,
  isConversationTab,
  openConversationId,
  shownRows,
  tabCount,
} from "@/chat/activity/activity-groups";
import type { ChatData } from "@/chat/data/chat-data";
import { conversationContent } from "@/chat/messages/conversation-content";
import { placeHeld } from "@/chat/sidebar/held-place";
import { useHeldRow } from "@/chat/sidebar/use-held-row";
import type { ShownActivityTab } from "@/chat/view/chat-view";
import { ActivityTabs } from "@/components/chat/activity/activity-tabs";
import { ActivityGroup } from "@/components/chat/activity/list/activity-group";
import { ActivityPane } from "@/components/chat/activity/list/activity-pane";
import { ActivitySplit } from "@/components/chat/activity/list/activity-split";
import { useActivityKeys } from "@/components/chat/activity/list/use-activity-keys";
import { MarkReadButton } from "@/components/chat/activity/mark-read-button";
import { CheckIcon } from "@/components/chat/chat-icons";
import { HomeBody } from "@/components/chat/home/home-body";
import { HomeHeader } from "@/components/chat/home/home-header";
import { HomeScreen } from "@/components/chat/home/home-screen";
import { ListEmpty } from "@/components/chat/home/list-empty";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { ThreadsList } from "@/components/chat/threads/threads-list";
import { usePaneId } from "@/panes/pane-context";

const EMPTY_COPY: Record<ConversationTab, string> = {
  unread: "Unread channels, DMs, apps and thread replies show up here.",
  mentions: "Conversations where someone mentions you show up here.",
  dms: "Direct messages with something new show up here.",
  all: "Your conversations show up here.",
};

const toggled = (
  folded: ReadonlySet<ActivityGroupKind>,
  kind: ActivityGroupKind
): ReadonlySet<ActivityGroupKind> => {
  const next = new Set(folded);
  if (!next.delete(kind)) {
    next.add(kind);
  }
  return next;
};

export function ActivityScreen({
  data,
  requested,
  rows,
  tab,
}: {
  readonly data: ChatData;
  readonly requested: ConversationId | undefined;
  readonly rows: readonly SidebarRow[];
  readonly tab: ShownActivityTab;
}) {
  const { members } = useChatDirectory();
  const [folded, setFolded] = useState(FOLDED_BY_DEFAULT);
  const threaded = data.sidebar.data?.threads ?? NO_SIDEBAR_THREADS;
  const scope = { members, threaded: new Set(threaded.conversations) };
  const threads = !isConversationTab(tab);
  const openId = threads
    ? null
    : openConversationId(tab, requested, rows, scope);
  const held = useHeldRow(rows, openId);
  const groups = threads
    ? []
    : placeHeld(rows, held, (placed) => activityGroups(tab, placed, scope));
  const actions = useActivityKeys({
    open: openId,
    pinned: requested !== undefined,
    rows: shownRows(groups, folded),
    tab,
  });
  const open = rows.find((row) => row.conversation.id === openId) ?? null;
  const loading = data.sidebar.loading && rows.length === 0;
  /* Paper MP8: in a split pane Notifications is its list; rows open inside the pane. */
  const inPane = usePaneId() !== null;
  const list = (
    <nav
      aria-label="Notifications conversations"
      className="flex min-w-0 flex-1 flex-col overflow-y-auto pt-2.5 pr-2 pb-4 pl-4 [scrollbar-gutter:stable]"
    >
      {groups.map((group) => (
        <ActivityGroup
          folded={folded.has(group.kind)}
          group={group}
          key={group.kind}
          onToggle={() => setFolded(toggled(folded, group.kind))}
          openId={openId}
          tab={tab}
        />
      ))}
    </nav>
  );
  let body = (
    <div className="flex min-h-0 flex-1">
      {inPane ? (
        list
      ) : (
        <ActivitySplit
          list={list}
          preview={
            open === null ? null : (
              <ActivityPane
                content={conversationContent(data)}
                conversation={
                  data.messages.data?.conversation ?? open.conversation
                }
                key={open.conversation.id}
                onMarkRead={actions.markRead}
                row={open}
              />
            )
          }
        />
      )}
    </div>
  );
  if (!isConversationTab(tab)) {
    body = <ThreadsList data={data} />;
  } else if (groups.length === 0 && !loading) {
    body = (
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
    <HomeScreen>
      <HomeHeader
        icon={BellIcon}
        tabs={
          <ActivityTabs
            active={tab}
            aside={
              inPane || threads ? null : (
                <MarkReadButton
                  icon={ChecksIcon}
                  label="Mark all read"
                  onClick={actions.markAllRead}
                  shortcut="⇧E"
                />
              )
            }
            countOf={(shown) =>
              isConversationTab(shown)
                ? tabCount(shown, rows, scope)
                : threaded.withReplies
            }
          />
        }
        title="Notifications"
      />
      {body}
    </HomeScreen>
  );
}
