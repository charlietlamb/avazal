import type { Conversation } from "@avazal/schema/chat/chat";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { HeaderBar } from "@avazal/ui/components/header-bar/header-bar";
import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { cn } from "@avazal/ui/lib/utils";
import { ChatLink } from "@/components/chat/chat-link";
import { InConversation } from "@/components/chat/conversation/in-conversation";
import { ThreadFollowButton } from "@/components/chat/threads/thread-follow-button";
import { ThreadSourceMark } from "@/components/chat/threads/thread-source-mark";
import { CloseIcon } from "@/components/icons/app-icons";
import { usePaneBar } from "@/panes/frame/pane-header";
import { usePaneId } from "@/panes/pane-context";

export function ThreadPaneHeader({
  conversation,
  loading,
  root,
}: {
  readonly conversation: Conversation;
  readonly loading: boolean;
  readonly root: ChatMessage;
}) {
  const bar = usePaneBar({ compact: true });
  const inPane = usePaneId() !== null;
  return (
    <SidePane.Header
      className={cn("pl-2.5", bar.className)}
      data-pane-drag={bar.id ?? undefined}
      size="pane"
    >
      {bar.lead}
      <ThreadSourceMark root={root} />
      <span className="flex min-w-0 flex-1 items-center gap-1.5 text-message tracking-control">
        <HeaderBar.Title
          className="shrink-0 text-message"
          data-pane-title={bar.id === null ? undefined : ""}
        >
          Thread
        </HeaderBar.Title>
        <InConversation conversation={conversation} />
      </span>
      {loading ? null : (
        <ThreadFollowButton conversation={conversation} root={root} />
      )}
      {inPane ? null : (
        <IconButton
          aria-label="Close thread"
          className="[&_svg]:size-3.5"
          nativeButton={false}
          render={
            <ChatLink
              to={{
                kind: "conversation",
                conversationId: conversation.id,
                threadId: null,
              }}
            />
          }
          size="lg"
          variant="toolbar"
        >
          <CloseIcon />
        </IconButton>
      )}
      {bar.trail}
    </SidePane.Header>
  );
}
