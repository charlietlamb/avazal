import type { SidebarRow } from "@avazal/schema/chat/api/read";
import type { Conversation } from "@avazal/schema/chat/chat";
import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { authorsOf } from "@/chat/messages/conversation-content";
import { ActivityPaneHeader } from "@/components/chat/activity/list/activity-pane-header";
import type {
  ConversationContent,
  ThreadContent,
} from "@/components/chat/conversation/conversation-screen";
import { ConversationStream } from "@/components/chat/conversation/conversation-stream";
import { ThreadPane } from "@/components/chat/threads/thread-pane";

// Reads like the conversation screen: scrolling to the newest message marks it read.
export function ActivityPane({
  content,
  conversation,
  onMarkRead,
  row,
  thread = null,
}: {
  readonly content: ConversationContent;
  readonly conversation: Conversation;
  readonly onMarkRead: () => void;
  readonly row: SidebarRow;
  readonly thread?: ThreadContent | null;
}) {
  const authors = authorsOf(content.messages);
  return (
    <SidePane.Layout
      pane={
        thread === null ? null : (
          <ThreadPane
            conversation={conversation}
            failure={thread.failure}
            importing={thread.importing ?? false}
            loading={thread.loading}
            thread={thread.page}
          />
        )
      }
    >
      <section
        className="relative flex min-h-0 min-w-0 flex-1 flex-col"
        data-chat-dropzone=""
      >
        <ActivityPaneHeader
          memberIds={authors}
          onMarkRead={onMarkRead}
          row={row}
        />
        <ConversationStream
          authors={authors}
          autoRead={!content.loading}
          content={content}
          conversation={conversation}
        />
      </section>
    </SidePane.Layout>
  );
}
