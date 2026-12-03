import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { isBlankRichText } from "@avazal/schema/chat/messages/rich-text";
import {
  conversationPlace,
  conversationWithId,
  firstWord,
  speakerOf,
} from "@/chat/directory/chat-directory";
import { NewRunMedia } from "@/components/agents/new-run/new-run-media";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { PreviewText } from "@/components/chat/rich/inline/preview-text";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function NewRunMessage({ message }: { readonly message: ChatMessage }) {
  const { conversations, members } = useChatDirectory();
  const speaker = speakerOf(message.author, members);
  return (
    <figure className="flex min-w-0 items-center gap-1 pt-2.5 pr-4 pl-3 text-label leading-4.5">
      <span className="shrink-0 pr-0.5 text-ink-faint">From</span>
      <span className="flex h-6 min-w-0 items-center gap-1.5 pr-1.5 pl-1">
        <ChatAvatar size="xs" speaker={speaker} />
        <span className="shrink-0 text-ink-secondary">
          {firstWord(speaker.name)}
        </span>
        {isBlankRichText(message.content) ? null : (
          <span className="min-w-0 truncate text-ink-muted">
            <PreviewText content={message.content} />
          </span>
        )}
        <NewRunMedia files={message.files} />
        <span className="shrink-0 text-ink-subtle">
          in{" "}
          {conversationPlace(
            conversationWithId(conversations, message.conversationId),
            members
          )}
        </span>
      </span>
    </figure>
  );
}
