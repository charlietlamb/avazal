import type { ChatMessage } from "@avazal/schema/chat-message";
import type { Speaker } from "@/chat/chat-directory";
import { useChatDisplay } from "@/chat/chat-display";
import { chatClock, stampTime } from "@/chat/chat-time";
import { shownName } from "@/chat/preference-view";
import { AppBadge } from "@/components/chat/app-badge";
import { useChatDirectory } from "@/components/chat/chat-context";
import { LinkOutLabel } from "@/components/chat/link-out-label";

export function MessageHeader({
  linksOut,
  message,
  speaker,
  withDay,
}: {
  readonly linksOut: boolean;
  readonly withDay: boolean;
  readonly message: ChatMessage;
  readonly speaker: Speaker;
}) {
  const { capabilities, members, now } = useChatDirectory();
  const { names } = useChatDisplay();
  const name =
    message.author._tag === "Member"
      ? shownName(members.get(message.author.memberId), speaker.name, names)
      : speaker.name;
  return (
    <div className="flex h-5 shrink-0 items-center gap-1.5">
      <span className="min-w-0 shrink-0 truncate font-medium text-ink text-label">
        {name}
      </span>
      {speaker.isApp ? <AppBadge /> : null}
      <time
        className="shrink-0 text-ink-subtle text-xs"
        dateTime={message.sentAt.toISOString()}
      >
        {withDay ? stampTime(message.sentAt, now) : chatClock(message.sentAt)}
      </time>
      {linksOut && capabilities?.linkOut ? (
        <span className="flex min-w-0 items-center gap-1 truncate text-ink-subtle text-xs">
          <span>·</span>
          <LinkOutLabel prefix="Actions open in" />
        </span>
      ) : null}
    </div>
  );
}
