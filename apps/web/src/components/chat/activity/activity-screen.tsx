import type { SidebarRow } from "@avazal/schema/chat/api/read";
import type { ConversationId } from "@avazal/schema/chat/ids";
import { Button } from "@avazal/ui/components/buttons/button";
import { Kbd } from "@avazal/ui/components/kbd";
import { BellIcon } from "@phosphor-icons/react";
import { useState } from "react";
import {
  type ActivityGroupKind,
  activityGroups,
  FOLDED_BY_DEFAULT,
  openConversationId,
  shownRows,
  tabCount,
  threadedConversations,
} from "@/chat/activity/activity-groups";
import type { ChatData } from "@/chat/data/chat-data";
import { conversationContent } from "@/chat/messages/conversation-content";
import type { ShownActivityTab } from "@/chat/view/chat-view";
import { ActivityTabs } from "@/components/chat/activity/activity-tabs";
import { ActivityGroup } from "@/components/chat/activity/list/activity-group";
import { ActivityPane } from "@/components/chat/activity/list/activity-pane";
import { ActivitySplit } from "@/components/chat/activity/list/activity-split";
import { useActivityKeys } from "@/components/chat/activity/list/use-activity-keys";
import { CheckIcon } from "@/components/chat/chat-icons";
import { HomeBody } from "@/components/chat/home/home-body";
import { HomeHeader } from "@/components/chat/home/home-header";
import { HomeScreen } from "@/components/chat/home/home-screen";
import { ListEmpty } from "@/components/chat/home/list-empty";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { usePaneId } from "@/panes/pane-context";

const EMPTY_COPY: Record<ShownActivityTab, string> = {
  unread: "Unread channels, DMs and apps show up here.",
  mentions: "Conversations where someone mentions you show up here.",
  dms: "Direct messages with something new show up here.",
  threads: "Conversations with new replies in threads you follow show up here.",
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
  const scope = { members, threaded: threadedConversations(data.threads.data) };
  const openId = openConversationId(tab, requested, rows, scope);
  const groups = activityGroups(tab, rows, scope);
  const actions = useActivityKeys({
    open: openId,
    pinned: requested !== undefined,
    rows: shownRows(groups, folded),
    tab,
  });
  const open = rows.find((row) => row.conversation.id === openId) ?? null;
  const loading = data.sidebar.loading && rows.length === 0;
  /* Paper MP8: in a split pane Activity is its list; rows open inside the pane. */
  const inPane = usePaneId() !== null;
  const list = (
    <nav
      aria-label="Activity conversations"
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
  return (
    <HomeScreen>
      <HomeHeader
        icon={BellIcon}
        tabs={
          <ActivityTabs
            active={tab}
            aside={
              inPane ? null : (
                <Button
                  className="shrink-0 gap-1.5 px-2 text-ink-muted"
                  onClick={actions.markAllRead}
                  size="compact-md"
                  variant="ghost"
                >
                  Mark all read
                  <Kbd>⇧E</Kbd>
                </Button>
              )
            }
            countOf={(shown) => tabCount(shown, rows, scope)}
          />
        }
        title="Activity"
      />
      {groups.length === 0 && !loading ? (
        <HomeBody>
          <ListEmpty
            description={EMPTY_COPY[tab]}
            icon={<CheckIcon />}
            title="You're all caught up"
          />
        </HomeBody>
      ) : (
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
      )}
    </HomeScreen>
  );
}
