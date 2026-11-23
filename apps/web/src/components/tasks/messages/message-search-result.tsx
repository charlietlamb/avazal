import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { weekdayClock } from "@avazal/ui/lib/time/time-label";
import { Combobox } from "@base-ui/react/combobox";
import { conversationTitle, speakerOf } from "@/chat/directory/chat-directory";
import { laterPreview } from "@/chat/later/later-view";
import type { SearchLookups } from "@/chat/search/search-lookups";

export function MessageSearchResult({
  message,
  lookups,
  disabled,
}: {
  readonly message: ChatMessage;
  readonly lookups: SearchLookups;
  readonly disabled: boolean;
}) {
  const speaker = speakerOf(message.author, lookups.members);
  const conversation = lookups.conversations.get(message.conversationId);
  const place =
    conversation === undefined
      ? "Conversation"
      : conversationTitle(conversation, lookups.members);
  return (
    <Combobox.Item
      className="flex h-16 cursor-default flex-col justify-center gap-0.5 rounded-control px-2 text-label outline-none data-highlighted:bg-menu-selected data-disabled:opacity-50"
      disabled={disabled}
      value={message}
    >
      <span className="flex w-full min-w-0 items-center gap-1.5 text-xs">
        <span className="max-w-32 truncate font-medium text-ink-menu">
          {speaker.name}
        </span>
        <span className="min-w-0 flex-1 truncate text-ink-faint">{place}</span>
        <time
          className="shrink-0 text-ink-subtle tabular-nums"
          dateTime={message.sentAt.toISOString()}
        >
          {weekdayClock(message.sentAt)}
        </time>
      </span>
      <span className="w-full truncate text-ink-body">
        {laterPreview(message)}
      </span>
    </Combobox.Item>
  );
}
