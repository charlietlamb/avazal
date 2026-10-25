import type { ChatMessage } from "@avazal/schema/chat-message";
import { externalOrg, orgsById } from "@/chat/channel-admin";
import type { Speaker } from "@/chat/chat-directory";
import { useChatDisplay } from "@/chat/chat-display";
import { chatClock, stampTime } from "@/chat/chat-time";
import { shownName } from "@/chat/preference-view";
import { AppBadge } from "@/components/chat/app-badge";
import { useChatDirectory } from "@/components/chat/chat-context";
import { LinkOutLabel } from "@/components/chat/link-out-label";

export function MessageHeader({
  edited = false,
  linksOut,
  message,
  speaker,
  withDay,
}: {
  readonly edited?: boolean;
  readonly linksOut: boolean;
  readonly withDay: boolean;
  readonly message: ChatMessage;
  readonly speaker: Speaker;
}) {
  const { capabilities, members, now, orgs } = useChatDirectory();
  const { names } = useChatDisplay();
  const member =
    message.author._tag === "Member"
      ? members.get(message.author.memberId)
      : undefined;
  const name =
    message.author._tag === "Member"
      ? shownName(member, speaker.name, names)
      : speaker.name;
  const org = externalOrg(member, orgsById(orgs));
  return (
    <div className="flex h-5 shrink-0 items-center gap-1.5">
      <span className="min-w-0 shrink-0 truncate font-medium text-ink text-label">
        {name}
      </span>
      {speaker.isApp ? <AppBadge /> : null}
      {org === null ? null : (
        <span className="shrink-0 text-2xs text-ink-muted leading-3.5">
          {org.name}
        </span>
      )}
      <time
        className="shrink-0 text-ink-subtle text-xs"
        dateTime={message.sentAt.toISOString()}
      >
        {withDay ? stampTime(message.sentAt, now) : chatClock(message.sentAt)}
      </time>
      {edited ? (
        <span className="shrink-0 text-ink-subtle text-xs">(edited)</span>
      ) : null}
      {linksOut && capabilities?.linkOut ? (
        <span className="flex min-w-0 items-center gap-1 truncate text-ink-subtle text-xs">
          <span>·</span>
          <LinkOutLabel prefix="Actions open in" />
        </span>
      ) : null}
    </div>
  );
}
