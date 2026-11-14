import type { Conversation } from "@avazal/schema/chat/chat";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { HeaderBar } from "@avazal/ui/components/header-bar/header-bar";
import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { cn } from "@avazal/ui/lib/utils";
import { conversationTitle } from "@/chat/directory/chat-directory";
import { ChatLink } from "@/components/chat/chat-link";
import { ConversationIcon } from "@/components/chat/conversation/conversation-icon";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { ThreadMeta } from "@/components/chat/threads/thread-meta";
import { ThreadSourceMark } from "@/components/chat/threads/thread-source-mark";
import { CloseIcon } from "@/components/icons/app-icons";
import { PANE_BAR, PaneControls, PaneNav } from "@/panes/frame/pane-header";
import { usePaneHeaderClaim, usePaneId } from "@/panes/pane-context";

export function ThreadPaneHeader({
  conversation,
  loading,
  root,
}: {
  readonly conversation: Conversation;
  readonly loading: boolean;
  readonly root: ChatMessage;
}) {
  const { members } = useChatDirectory();
  const paneId = usePaneHeaderClaim(usePaneId() !== null);
  return (
    <>
      <SidePane.Header
        className={cn(
          "pl-2.5",
          !loading && "border-b-0",
          paneId !== null && PANE_BAR
        )}
        data-pane-drag={paneId ?? undefined}
        size="pane"
      >
        {paneId === null ? null : <PaneNav />}
        <ThreadSourceMark root={root} />
        <HeaderBar.Title data-pane-title={paneId === null ? undefined : ""}>
          Thread
        </HeaderBar.Title>
        <span className="flex min-w-0 flex-1 items-center gap-1 pl-0.5 text-ink-muted text-label leading-5">
          <ConversationIcon
            className="size-3 shrink-0"
            conversation={conversation}
          />
          <span className="truncate">
            {conversationTitle(conversation, members)}
          </span>
        </span>
        {paneId === null ? (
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
        ) : (
          <PaneControls id={paneId} />
        )}
      </SidePane.Header>
      {loading ? null : <ThreadMeta conversation={conversation} root={root} />}
    </>
  );
}
