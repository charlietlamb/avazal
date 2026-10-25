import type { Conversation } from "@avazal/schema/chat";
import { cn } from "@avazal/ui/lib/utils";
import { conversationSpeaker, conversationTitle } from "@/chat/chat-directory";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatLink } from "@/components/chat/chat-link";
import { ConversationIcon } from "@/components/chat/conversation-icon";
import { CloseIcon } from "@/components/mail/nav-icons";
import {
  ACTIVE_TAB,
  TAB,
  TAB_CLOSE,
  TAB_TITLE,
} from "@/components/shell/tab-styles";

export function ConversationTab({
  active,
  conversation,
  onClose,
}: {
  readonly active: boolean;
  readonly conversation: Conversation;
  readonly onClose: () => void;
}) {
  const { me, members } = useChatDirectory();
  const speaker = conversationSpeaker(conversation, members, me);
  return (
    <li
      className={cn(TAB, "w-45", active && ACTIVE_TAB)}
      onAuxClick={(event) => {
        if (event.button === 1) {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <ChatLink
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex h-full min-w-0 flex-1 items-center gap-2 outline-none focus-visible:ring-2 focus-visible:ring-ring/30 [&_svg]:shrink-0",
          active ? "[&_svg]:text-ink" : "[&_svg]:text-ink-faint"
        )}
        to={{
          kind: "conversation",
          conversationId: conversation.id,
          threadId: null,
        }}
      >
        {speaker === null ? (
          <ConversationIcon conversation={conversation} />
        ) : (
          <ChatAvatar size="xs" speaker={speaker} />
        )}
        <span className={TAB_TITLE}>
          {conversationTitle(conversation, members)}
        </span>
      </ChatLink>
      <button
        aria-label={`Close ${conversationTitle(conversation, members)}`}
        className={cn(
          TAB_CLOSE,
          active
            ? "flex"
            : "hidden group-focus-within/tab:flex group-hover/tab:flex"
        )}
        data-tab-close=""
        onClick={onClose}
        type="button"
      >
        <CloseIcon />
      </button>
    </li>
  );
}
