import type { Conversation } from "@avazal/schema/chat/chat";
import { cn } from "@avazal/ui/lib/utils";
import type { ConversationPanel } from "@/chat/view/chat-view";
import { AddBookmarkButton } from "@/components/chat/tabs/bookmarks/add-bookmark-button";
import { ConversationBookmarks } from "@/components/chat/tabs/conversation/conversation-bookmarks";
import { useConversationBookmarks } from "@/components/chat/tabs/conversation/use-conversation-bookmarks";

export function ConversationBookmarksStrip({
  conversation,
  panel,
}: {
  readonly conversation: Conversation;
  readonly panel: ConversationPanel;
}) {
  const { editable, nodes } = useConversationBookmarks(conversation);
  const shown = panel.kind !== "canvas" && nodes.length > 0;
  return (
    <div
      className={cn(
        "box-content flex h-9 shrink-0 items-center gap-1 border-border border-b pr-3 pl-2.5",
        !shown && "hidden"
      )}
    >
      <ConversationBookmarks
        conversation={conversation}
        editable={editable}
        nodes={nodes}
        shown={shown}
      />
      {editable ? <AddBookmarkButton /> : null}
    </div>
  );
}
