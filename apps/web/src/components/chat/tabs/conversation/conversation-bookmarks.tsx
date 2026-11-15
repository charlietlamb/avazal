import type { Conversation } from "@avazal/schema/chat/chat";
import { useBookmarkMutations } from "@/chat/surfaces/surfaces-mutations";
import { useSurfacesUi } from "@/chat/surfaces/surfaces-ui";
import type { ConversationPanel } from "@/chat/view/chat-view";
import {
  useChatDirectory,
  useServiceName,
} from "@/components/chat/shell/chat-context";
import { BookmarkDialog } from "@/components/chat/tabs/bookmarks/bookmark-dialog";
import { BookmarksRow } from "@/components/chat/tabs/bookmarks/bookmarks-row";
import { useConversationBookmarks } from "@/components/chat/tabs/conversation/use-conversation-bookmarks";

export function ConversationBookmarks({
  conversation,
  panel,
}: {
  readonly conversation: Conversation;
  readonly panel: ConversationPanel;
}) {
  const { workspaceId } = useChatDirectory();
  const ui = useSurfacesUi();
  const service = useServiceName();
  const mutations = useBookmarkMutations(workspaceId, conversation.id, service);
  const { editable, nodes } = useConversationBookmarks(conversation);
  const dialog = ui.bookmarkDialog;
  return (
    <>
      {nodes.length === 0 || panel.kind === "canvas" ? null : (
        <BookmarksRow
          editable={editable}
          nodes={nodes}
          onRemove={(bookmark) => mutations.remove(bookmark.id)}
        />
      )}
      {dialog === null ? null : (
        <BookmarkDialog
          dialog={dialog}
          onSave={(request) => {
            if (dialog.kind === "edit") {
              mutations.edit(dialog.bookmark.id, request);
            } else {
              mutations.add(request);
            }
          }}
        />
      )}
    </>
  );
}
