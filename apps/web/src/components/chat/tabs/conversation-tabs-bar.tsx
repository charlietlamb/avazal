import type { Conversation } from "@avazal/schema/chat";
import { useQuery } from "@tanstack/react-query";
import { bookmarkTree } from "@/chat/bookmark-cache";
import type { ConversationPanel } from "@/chat/chat-view";
import { conversationTabs, panelKey } from "@/chat/conversation-tabs";
import { useSurfacesBackend } from "@/chat/surfaces-backend";
import { useBookmarkMutations } from "@/chat/surfaces-mutations";
import { bookmarksQuery, pinsQuery } from "@/chat/surfaces-queries";
import { setSurfacesUi, useSurfacesUi } from "@/chat/surfaces-ui";
import { usePinsSync } from "@/chat/use-pins-sync";
import { useChatDirectory } from "@/components/chat/chat-context";
import { PlusSmallIcon } from "@/components/chat/surfaces/surface-icons";
import { BOOKMARK_ICON_BUTTON } from "@/components/chat/tabs/bookmark-chip";
import { BookmarkDialog } from "@/components/chat/tabs/bookmark-dialog";
import { BookmarkItems } from "@/components/chat/tabs/bookmark-items";
import { ConversationTab } from "@/components/chat/tabs/conversation-tab";

export function ConversationTabsBar({
  conversation,
  panel,
}: {
  readonly conversation: Conversation;
  readonly panel: ConversationPanel;
}) {
  const backend = useSurfacesBackend();
  const { capabilities, workspaceId } = useChatDirectory();
  const ui = useSurfacesUi();
  const withPins = capabilities?.pins === true;
  const withBookmarks = capabilities?.bookmarks === true;
  const pins = useQuery(
    pinsQuery(backend, workspaceId, conversation.id, withPins)
  );
  const bookmarks = useQuery(
    bookmarksQuery(backend, workspaceId, conversation.id, withBookmarks)
  );
  usePinsSync(workspaceId, conversation.id, withPins);
  const service = capabilities?.linkOut?.label ?? "The chat service";
  const mutations = useBookmarkMutations(workspaceId, conversation.id, service);
  const tabs = conversationTabs(
    conversation.tabs,
    withPins ? { count: pins.data?.messages.length ?? null } : null
  );
  const nodes = bookmarkTree(bookmarks.data ?? { bookmarks: [] });
  const active = panelKey(panel);
  return (
    <nav
      aria-label="Conversation tabs"
      className="no-scrollbar flex h-9 shrink-0 items-center gap-5 overflow-x-auto overflow-y-hidden border-border border-b pr-3 pl-6"
    >
      {tabs.map((tab) => (
        <ConversationTab
          active={tab.key === active}
          count={tab.count}
          key={tab.key}
          panel={tab.panel}
        >
          {tab.label}
        </ConversationTab>
      ))}
      {nodes.length === 0 ? null : (
        <>
          <span className="h-3.5 w-px shrink-0 bg-border" />
          <BookmarkItems
            editable={withBookmarks}
            nodes={nodes}
            onRemove={(bookmark) => mutations.remove(bookmark.id)}
          />
        </>
      )}
      <span className="flex-1" />
      <span className="flex shrink-0 items-center gap-0.5">
        {withBookmarks ? (
          <button
            aria-label="Add a bookmark"
            className={BOOKMARK_ICON_BUTTON}
            onClick={() => setSurfacesUi({ bookmarkDialog: { kind: "add" } })}
            type="button"
          >
            <PlusSmallIcon />
          </button>
        ) : null}
      </span>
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
    </nav>
  );
}
