import type { SidebarRow } from "@avazal/schema/chat/api/read";
import type { Conversation } from "@avazal/schema/chat/chat";
import { authorsOf } from "@/chat/messages/conversation-content";
import { UnreadPaneHeader } from "@/components/chat/activity/unread/unread-pane-header";
import type { ConversationContent } from "@/components/chat/conversation/conversation-screen";
import { ConversationStream } from "@/components/chat/conversation/conversation-stream";

export function UnreadPane({
  content,
  conversation,
  onMarkRead,
  row,
}: {
  readonly content: ConversationContent;
  readonly conversation: Conversation;
  readonly onMarkRead: () => void;
  readonly row: SidebarRow;
}) {
  const authors = authorsOf(content.messages);
  return (
    <section
      className="relative flex min-h-0 min-w-0 flex-1 flex-col"
      data-chat-dropzone=""
    >
      <UnreadPaneHeader memberIds={authors} onMarkRead={onMarkRead} row={row} />
      <ConversationStream
        authors={authors}
        autoRead
        content={content}
        conversation={conversation}
      />
    </section>
  );
}
