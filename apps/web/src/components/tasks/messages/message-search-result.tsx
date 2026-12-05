import type { RemoteMessageHit } from "@avazal/schema/chat/api/search";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import { ComboboxItem } from "@avazal/ui/components/ui/combobox/combobox-item";
import { weekdayClock } from "@avazal/ui/lib/time/time-label";
import { speakerOf } from "@/chat/directory/chat-directory";
import type { SearchLookups } from "@/chat/search/search-lookups";

export function MessageSearchResult({
  message,
  lookups,
  disabled,
}: {
  readonly message: RemoteMessageHit;
  readonly lookups: SearchLookups;
  readonly disabled: boolean;
}) {
  const speaker = speakerOf(
    message.author ??
      (message.authorId === null
        ? { _tag: "Unknown" }
        : { _tag: "Member", memberId: message.authorId }),
    lookups.members
  );
  const place = message.channelName ?? "Conversation";
  return (
    <ComboboxItem
      className="h-16 flex-col justify-center gap-0.5 rounded-control text-label data-disabled:opacity-50"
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
        {plainText(message.content)}
      </span>
    </ComboboxItem>
  );
}
