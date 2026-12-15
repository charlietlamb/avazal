import type { Conversation } from "@avazal/schema/chat/chat";
import { TabFitRuler } from "@avazal/ui/components/tabs/tab-fit-ruler";
import { TabFitRulerItem } from "@avazal/ui/components/tabs/tab-fit-ruler-item";
import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { useTabFit } from "@avazal/ui/hooks/use-tab-fit";
import { cn } from "@avazal/ui/lib/utils";
import { panelKey } from "@/chat/channels/conversation-tabs";
import { useTabWarmup } from "@/chat/tabs/use-tab-warmup";
import type { ConversationPanel } from "@/chat/view/chat-view";
import { AddTabButton } from "@/components/chat/tabs/add-tab-button";
import { BOOKMARK_DIVIDER } from "@/components/chat/tabs/bookmarks/bookmark-chip";
import { ConversationAddButton } from "@/components/chat/tabs/conversation/conversation-add-button";
import { ConversationBookmarks } from "@/components/chat/tabs/conversation/conversation-bookmarks";
import { ConversationTab } from "@/components/chat/tabs/conversation/conversation-tab";
import { ConversationTabFace } from "@/components/chat/tabs/conversation/conversation-tab-face";
import { useConversationBookmarks } from "@/components/chat/tabs/conversation/use-conversation-bookmarks";
import { useConversationTabs } from "@/components/chat/tabs/conversation/use-conversation-tabs";
import { MoreTabsFace } from "@/components/chat/tabs/more-tabs-face";
import { MoreTabsMenu } from "@/components/chat/tabs/more-tabs-menu";
import { TAB_ICONS } from "@/components/chat/tabs/tab-icons";

export function ConversationTabsBar({
  conversation,
  onActions,
  panel,
}: {
  readonly conversation: Conversation;
  readonly onActions?: (slot: HTMLElement | null) => void;
  readonly panel: ConversationPanel;
}) {
  const tabs = useConversationTabs(conversation);
  const { editable, nodes, settled } = useConversationBookmarks(conversation);
  const bookmarksShown = panel.kind !== "canvas" && nodes.length > 0;
  const active = panelKey(panel);
  const { fitted, nav, row, ruler, trailing } = useTabFit(
    tabs,
    active,
    tabs.map((tab) => `${tab.key}\u0000${tab.label}`).join("\n")
  );
  const warm = useTabWarmup(conversation.id);
  return (
    <div className="@container/tab-bar relative flex shrink-0 items-center gap-2 overflow-hidden border-border border-b pr-3">
      <Tabs
        aria-label="Conversation tabs"
        className={cn(
          "min-w-0 flex-1 overflow-hidden pr-1 pl-4",
          !(fitted && settled) && "invisible"
        )}
        data-pane-links=""
        ref={nav}
        size="md"
        variant="underline"
      >
        {row.inline.map((tab) => (
          <ConversationTab
            active={tab.key === active}
            icon={TAB_ICONS[tab.panel.kind]}
            key={tab.key}
            onIntent={() => warm(tab.panel)}
            panel={tab.panel}
          >
            {tab.label}
          </ConversationTab>
        ))}
        {row.overflow.length === 0 ? null : (
          <MoreTabsMenu tabs={row.overflow} />
        )}
        <span
          className="flex min-w-0 max-w-1/2 shrink-0 items-center gap-1 empty:hidden"
          ref={trailing}
        >
          {bookmarksShown ? (
            <span aria-hidden="true" className={cn(BOOKMARK_DIVIDER, "mr-3")} />
          ) : null}
          <ConversationBookmarks
            conversation={conversation}
            editable={editable}
            nodes={nodes}
            shown={bookmarksShown}
          />
          {editable ? (
            <ConversationAddButton to={conversation.id} />
          ) : (
            <AddTabButton to={conversation.id} />
          )}
        </span>
      </Tabs>
      <TabFitRuler more={<MoreTabsFace />} ref={ruler} variant="underline">
        {tabs.map((tab) => (
          <TabFitRulerItem
            active={tab.key === active}
            key={tab.key}
            tabKey={tab.key}
          >
            <ConversationTabFace icon={TAB_ICONS[tab.panel.kind]}>
              {tab.label}
            </ConversationTabFace>
          </TabFitRulerItem>
        ))}
      </TabFitRuler>
      <div
        className="flex shrink-0 items-center gap-1 [&_[data-status-label]]:sr-only @4xl/tab-bar:[&_[data-status-label]]:not-sr-only"
        data-tab-actions=""
        ref={onActions}
      />
    </div>
  );
}
