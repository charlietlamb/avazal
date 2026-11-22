import type { Conversation } from "@avazal/schema/chat/chat";
import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
import type { BookmarkNode } from "@/chat/saved/bookmark-cache";
import { useBookmarkMutations } from "@/chat/surfaces/surfaces-mutations";
import { useSurfacesUi } from "@/chat/surfaces/surfaces-ui";
import {
  useChatDirectory,
  useServiceName,
} from "@/components/chat/shell/chat-context";
import { BookmarkDialog } from "@/components/chat/tabs/bookmarks/bookmark-dialog";
import { BookmarksRow } from "@/components/chat/tabs/bookmarks/bookmarks-row";

export function ConversationBookmarks({
  conversation,
  editable,
  nodes,
  shown,
}: {
  readonly conversation: Conversation;
  readonly editable: boolean;
  readonly nodes: readonly BookmarkNode[];
  readonly shown: boolean;
}) {
  const { workspaceId } = useChatDirectory();
  const ui = useSurfacesUi();
  const service = useServiceName();
  const mutations = useBookmarkMutations(workspaceId, conversation.id, service);
  return (
    <>
      {shown && nodes.length > 0 ? (
        <BookmarksRow
          editable={editable}
          nodes={nodes}
          onRemove={(bookmark) => mutations.remove(bookmark.id)}
        />
      ) : null}
      <DialogPresence value={ui.bookmarkDialog}>
        {(dialog) => (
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
      </DialogPresence>
    </>
  );
}
