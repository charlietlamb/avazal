import type { Conversation } from "@avazal/schema/chat/chat";
import { useQuery } from "@tanstack/react-query";
import { bookmarkTree } from "@/chat/saved/bookmark-cache";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { bookmarksQuery } from "@/chat/surfaces/surfaces-queries";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function useConversationBookmarks(conversation: Conversation) {
  const backend = useSurfacesBackend();
  const { capabilities, workspaceId } = useChatDirectory();
  const editable = capabilities?.bookmarks === true;
  const bookmarks = useQuery(
    bookmarksQuery(backend, workspaceId, conversation.id, editable)
  );
  return {
    editable,
    nodes: bookmarkTree(bookmarks.data ?? { bookmarks: [] }),
    settled: !bookmarks.isLoading,
  };
}
