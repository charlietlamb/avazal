import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import { clock12 } from "@avazal/ui/lib/time/time-label";
import { cn } from "@avazal/ui/lib/utils";
import {
  conversationTitle,
  conversationWithId,
  isChannel,
  speakerOf,
} from "@/chat/directory/chat-directory";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function MessageQuote({
  className,
  message,
  withPlace = false,
}: {
  readonly className?: string;
  readonly message: ChatMessage;
  readonly withPlace?: boolean;
}) {
  const { conversations, members } = useChatDirectory();
  const speaker = speakerOf(message.author, members);
  const conversation = withPlace
    ? conversationWithId(conversations, message.conversationId)
    : undefined;
  const place =
    conversation === undefined
      ? null
      : conversationTitle(conversation, members);
  const channel = isChannel(conversation);
  const text = plainText(message.content);
  return (
    <div className={cn("flex gap-2.5 rounded-lg px-3 py-2.5", className)}>
      <ChatAvatar speaker={speaker} />
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="truncate font-semibold text-ink text-xs">
          {[
            speaker.name,
            place === null ? null : `${channel ? "#" : ""}${place}`,
            clock12(message.sentAt),
          ]
            .filter((part) => part !== null)
            .join(" · ")}
        </span>
        <span className="line-clamp-3 text-ink-body text-label">
          {text === "" ? "Attachment" : text}
        </span>
      </div>
    </div>
  );
}
