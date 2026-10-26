import type { Conversation } from "@avazal/schema/chat";
import { cn } from "@avazal/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { bookmarkTree } from "@/chat/bookmark-cache";
import { type ConversationPanel, panelSearch } from "@/chat/chat-view";
import { conversationTabs, panelKey } from "@/chat/conversation-tabs";
import { useSurfacesBackend } from "@/chat/surfaces-backend";
import { useBookmarkMutations } from "@/chat/surfaces-mutations";
import { bookmarksQuery, pinsQuery } from "@/chat/surfaces-queries";
import { setSurfacesUi, useSurfacesUi } from "@/chat/surfaces-ui";
import { usePinsSync } from "@/chat/use-pins-sync";
import { useChatDirectory } from "@/components/chat/chat-context";
import { LinkOutLabel } from "@/components/chat/link-out-label";
import { PlusSmallIcon } from "@/components/chat/surfaces/surface-icons";
import { BookmarkDialog } from "@/components/chat/tabs/bookmark-dialog";
import { BookmarkItems } from "@/components/chat/tabs/bookmark-items";

const TAB =
  "flex h-8 shrink-0 items-center font-medium text-xs outline-none focus-visible:text-ink";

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
      className="no-scrollbar flex h-8 shrink-0 items-center gap-4.5 overflow-x-auto overflow-y-hidden border-border border-b pr-3 pl-6"
    >
      {tabs.map((tab) => (
        <Link
          aria-current={tab.key === active ? "page" : undefined}
          className={cn(
            TAB,
            tab.key === active
              ? "text-ink shadow-underline"
              : "text-ink-faint hover:text-ink-muted"
          )}
          key={tab.key}
          search={panelSearch(tab.panel)}
          to="."
        >
          {tab.label}
          {tab.count === null ? null : (
            <span className="pl-1.25 text-ink-subtle tabular-nums">
              {tab.count}
            </span>
          )}
        </Link>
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
            className="flex size-5 shrink-0 items-center justify-center rounded-tile text-ink-faint outline-none hover:bg-alpha-4 focus-visible:ring-2 focus-visible:ring-ring/30"
            onClick={() => setSurfacesUi({ bookmarkDialog: { kind: "add" } })}
            type="button"
          >
            <PlusSmallIcon />
          </button>
        ) : null}
        <LinkOutLabel className="shrink-0 text-2xs" to={conversation.id} />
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
