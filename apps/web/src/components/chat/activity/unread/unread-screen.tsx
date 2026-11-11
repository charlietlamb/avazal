import type { ActivityCounts, SidebarRow } from "@avazal/schema/chat/api/read";
import type { ConversationId } from "@avazal/schema/chat/ids";
import { Kbd } from "@avazal/ui/components/kbd";
import { BellIcon } from "@phosphor-icons/react";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  FOLDED_BY_DEFAULT,
  openConversationId,
  shownRows,
  type UnreadGroupKind,
  unreadCount,
  unreadGroups,
} from "@/chat/activity/unread-groups";
import type { ChatData } from "@/chat/data/chat-data";
import { conversationContent } from "@/chat/messages/conversation-content";
import { patchChatSearch } from "@/chat/search/chat-search-patches";
import { ActivityTabs } from "@/components/chat/activity/activity-tabs";
import { UnreadGroup } from "@/components/chat/activity/unread/unread-group";
import { UnreadPane } from "@/components/chat/activity/unread/unread-pane";
import { useUnreadKeys } from "@/components/chat/activity/unread/use-unread-keys";
import { CheckIcon } from "@/components/chat/chat-icons";
import { HomeBody } from "@/components/chat/home/home-body";
import { HomeHeader } from "@/components/chat/home/home-header";
import { HomeScreen } from "@/components/chat/home/home-screen";
import { ListEmpty } from "@/components/chat/home/list-empty";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

const toggled = (
  folded: ReadonlySet<UnreadGroupKind>,
  kind: UnreadGroupKind
): ReadonlySet<UnreadGroupKind> => {
  const next = new Set(folded);
  if (!next.delete(kind)) {
    next.add(kind);
  }
  return next;
};

export function UnreadScreen({
  counts,
  data,
  requested,
  rows,
}: {
  readonly counts: ActivityCounts | null;
  readonly data: ChatData;
  readonly requested: ConversationId | undefined;
  readonly rows: readonly SidebarRow[];
}) {
  const { members } = useChatDirectory();
  const [folded, setFolded] = useState(FOLDED_BY_DEFAULT);
  const navigate = useNavigate();
  const openId = openConversationId(requested, rows, members);
  const groups = unreadGroups(rows, members);
  const shown = shownRows(groups, folded);
  const actions = useUnreadKeys({ open: openId, rows: shown });
  const open = rows.find((row) => row.conversation.id === openId) ?? null;
  const loading = data.sidebar.loading && rows.length === 0;
  // Pin the default pick, or reading it would drop it and open the next one.
  useEffect(() => {
    if (requested === undefined && openId !== null) {
      navigate({
        to: ".",
        replace: true,
        search: patchChatSearch({
          kind: "activity",
          tab: "unread",
          conversationId: openId,
        }),
      }).catch(() => undefined);
    }
  }, [navigate, requested, openId]);
  return (
    <HomeScreen>
      <HomeHeader
        icon={BellIcon}
        tabs={
          <ActivityTabs
            active="unread"
            aside={
              <button
                className="flex shrink-0 items-center gap-1.5 font-medium text-ink-faint text-xs outline-none hover:text-ink-muted focus-visible:text-ink-muted"
                onClick={actions.markAllRead}
                type="button"
              >
                Mark all read
                <Kbd>⇧E</Kbd>
              </button>
            }
            counts={counts}
            unread={unreadCount(rows)}
          />
        }
        title="Activity"
      />
      {groups.length === 0 && open === null && !loading ? (
        <HomeBody>
          <ListEmpty
            description="Unread channels, DMs and apps show up here."
            icon={<CheckIcon />}
            title="You're all caught up"
          />
        </HomeBody>
      ) : (
        <div className="flex min-h-0 flex-1">
          <nav
            aria-label="Unread conversations"
            className="flex w-85 shrink-0 flex-col overflow-y-auto border-border border-r px-2 pt-2.5 pb-4 [scrollbar-gutter:stable]"
          >
            {groups.map((group) => (
              <UnreadGroup
                folded={folded.has(group.kind)}
                group={group}
                key={group.kind}
                onToggle={() => setFolded(toggled(folded, group.kind))}
                openId={openId}
              />
            ))}
          </nav>
          {open === null ? null : (
            <UnreadPane
              content={conversationContent(data)}
              conversation={
                data.messages.data?.conversation ?? open.conversation
              }
              key={open.conversation.id}
              onMarkRead={actions.markRead}
              row={open}
            />
          )}
        </div>
      )}
    </HomeScreen>
  );
}
