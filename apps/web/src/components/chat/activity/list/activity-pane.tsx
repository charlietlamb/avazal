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
import { PaneBarPartContext } from "@/panes/pane-context";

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
          <PaneBarPartContext value="aside">
            <ThreadPane content={thread} conversation={conversation} />
          </PaneBarPartContext>
        )
      }
    >
      <section
        className="relative flex min-h-0 min-w-0 flex-1 flex-col"
        data-chat-dropzone=""
      >
        <PaneBarPartContext value={thread === null ? "full" : "lead"}>
          <ActivityPaneHeader
            memberIds={authors}
            onMarkRead={onMarkRead}
            row={row}
          />
        </PaneBarPartContext>
        <ConversationStream
          authors={authors}
          autoFocus={false}
          autoRead={!content.loading}
          content={content}
          conversation={conversation}
        />
      </section>
    </SidePane.Layout>
  );
}
