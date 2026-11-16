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
    <figure className="mx-4 mt-3.5 flex h-6 max-w-[calc(100%-2rem)] items-center gap-1.5 self-start rounded-sm bg-alpha-4 pr-2 pl-1 text-xs leading-4 ring-1 ring-hairline ring-inset">
      <ChatAvatar size="xs" speaker={speaker} />
      <span className="shrink-0 font-medium text-ink-menu">
        {firstWord(speaker.name)}
      </span>
      {isBlankRichText(message.content) ? null : (
        <span className="min-w-0 truncate text-ink-muted">
          <PreviewText content={message.content} />
        </span>
      )}
      <NewRunMedia files={message.files} />
      <span aria-hidden="true" className="h-3 w-px shrink-0 bg-hairline" />
      <span className="shrink-0 text-ink-subtle">
        {conversationPlace(
          conversationWithId(conversations, message.conversationId),
          members
        )}
      </span>
    </figure>
  );
}
