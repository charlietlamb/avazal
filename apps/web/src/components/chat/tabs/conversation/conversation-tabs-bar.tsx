import type { Conversation } from "@avazal/schema/chat/chat";
import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { cn } from "@avazal/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import {
  conversationTabs,
  fitTabRow,
  panelKey,
  tabRow,
  untitledFileIds,
} from "@/chat/channels/conversation-tabs";
import { bookmarkTree } from "@/chat/saved/bookmark-cache";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { useBookmarkMutations } from "@/chat/surfaces/surfaces-mutations";
import {
  bookmarksQuery,
  tabTitlesQuery,
} from "@/chat/surfaces/surfaces-queries";
import { useSurfacesUi } from "@/chat/surfaces/surfaces-ui";
import { useTabWarmup } from "@/chat/tabs/use-tab-warmup";
import type { ConversationPanel } from "@/chat/view/chat-view";
import {
  useChatDirectory,
  useServiceName,
} from "@/components/chat/shell/chat-context";
import { AddTabButton } from "@/components/chat/tabs/add-tab-button";
import { BookmarkDialog } from "@/components/chat/tabs/bookmarks/bookmark-dialog";
import { BookmarksRow } from "@/components/chat/tabs/bookmarks/bookmarks-row";
import { ConversationAddButton } from "@/components/chat/tabs/conversation/conversation-add-button";
import { ConversationTab } from "@/components/chat/tabs/conversation/conversation-tab";
import { ConversationTabFace } from "@/components/chat/tabs/conversation/conversation-tab-face";
import { MoreTabsFace } from "@/components/chat/tabs/more-tabs-face";
import { MoreTabsMenu } from "@/components/chat/tabs/more-tabs-menu";
import { TAB_ICONS } from "@/components/chat/tabs/tab-icons";
import { useTabFit } from "@/components/chat/tabs/use-tab-fit";

export function ConversationTabsBar({
  conversation,
  onActions,
  panel,
}: {
  readonly conversation: Conversation;
  readonly onActions?: (slot: HTMLElement | null) => void;
  readonly panel: ConversationPanel;
}) {
  const backend = useSurfacesBackend();
  const { capabilities, workspaceId } = useChatDirectory();
  const ui = useSurfacesUi();
  const withBookmarks = capabilities?.bookmarks === true;
  const withTitles =
    capabilities?.canvases === true || capabilities?.lists === true;
  const bookmarks = useQuery(
    bookmarksQuery(backend, workspaceId, conversation.id, withBookmarks)
  );
  const service = useServiceName();
  const mutations = useBookmarkMutations(workspaceId, conversation.id, service);
  const titles = useQuery(
    tabTitlesQuery(
      backend,
      workspaceId,
      conversation.id,
      withTitles ? untitledFileIds(conversation.tabs) : []
    )
  );
  const tabs = conversationTabs(conversation.tabs, titles.data);
  const nodes = bookmarkTree(bookmarks.data ?? { bookmarks: [] });
  const active = panelKey(panel);
  const measured = useTabFit(
    tabs.map((tab) => `${tab.key}\u0000${tab.label}`).join("\n")
  );
  const row =
    measured.fit === null
      ? tabRow(tabs, active)
      : fitTabRow(tabs, active, measured.fit);
  const warm = useTabWarmup(conversation.id);
  return (
    <div className="shrink-0 shadow-[inset_0_-1px_0_var(--color-border)]">
      <div className="@container/tab-bar relative flex items-center gap-2 overflow-hidden pr-3">
        <Tabs
          aria-label="Conversation tabs"
          className={cn(
            "min-w-0 flex-1 overflow-hidden pr-1 pl-5.5",
            measured.fit === null && "invisible"
          )}
          data-pane-links=""
          ref={measured.nav}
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
          <span className="flex shrink-0 empty:hidden" ref={measured.trailing}>
            {nodes.length === 0 && withBookmarks ? (
              <ConversationAddButton to={conversation.id} />
            ) : (
              <AddTabButton to={conversation.id} />
            )}
          </span>
        </Tabs>
        <Tabs
          aria-hidden="true"
          className="pointer-events-none invisible absolute top-0 left-0 w-max"
          inert
          ref={measured.ruler}
          render={<div />}
          size="md"
          variant="underline"
        >
          {tabs.map((tab) => (
            <Tabs.Tab
              active={tab.key === active}
              data-tab-key={tab.key}
              key={tab.key}
              render={<span />}
            >
              <ConversationTabFace icon={TAB_ICONS[tab.panel.kind]}>
                {tab.label}
              </ConversationTabFace>
            </Tabs.Tab>
          ))}
          <Tabs.Tab active={false} data-tab-more="" render={<span />}>
            <MoreTabsFace />
          </Tabs.Tab>
        </Tabs>
        <div
          className="flex shrink-0 items-center gap-1 [&_[data-status-label]]:sr-only @4xl/tab-bar:[&_[data-status-label]]:not-sr-only"
          ref={onActions}
        />
      </div>
      {nodes.length === 0 || panel.kind === "canvas" ? null : (
        <BookmarksRow
          editable={withBookmarks}
          nodes={nodes}
          onRemove={(bookmark) => mutations.remove(bookmark.id)}
        />
      )}
      {ui.bookmarkDialog === null ? null : (
        <BookmarkDialog
          dialog={ui.bookmarkDialog}
          onSave={(request) => {
            const dialog = ui.bookmarkDialog;
            if (dialog?.kind === "edit") {
              mutations.edit(dialog.bookmark.id, request);
            } else {
              mutations.add(request);
            }
          }}
        />
      )}
    </div>
  );
}
