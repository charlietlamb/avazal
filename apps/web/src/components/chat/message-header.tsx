import type { ChatMessage } from "@avazal/schema/chat-message";
import { externalOrg, orgsById } from "@/chat/channel-admin";
import type { Speaker } from "@/chat/chat-directory";
import { useChatDisplay } from "@/chat/chat-display";
import { chatClock, stampTime } from "@/chat/chat-time";
import { shownName } from "@/chat/preference-view";
import { AppBadge } from "@/components/chat/app-badge";
import { useChatDirectory } from "@/components/chat/chat-context";
import { LinkOutLabel } from "@/components/chat/link-out-label";
import { MemberLink, MemberName } from "@/components/chat/member-link";
import { useMessageActions } from "@/components/chat/message-actions-context";

export function EditedMark({ at }: { readonly at: Date }) {
  const { now } = useChatDirectory();
  return (
    <span
      className="shrink-0 text-ink-subtle text-xs"
      title={`Edited ${stampTime(at, now)}`}
    >
      (edited)
    </span>
  );
}

function MessageTime({
  label,
  message,
}: {
  readonly label: string;
  readonly message: ChatMessage;
}) {
  const value = useMessageActions();
  const time = <time dateTime={message.sentAt.toISOString()}>{label}</time>;
  if (value === null) {
    return <span className="shrink-0 text-ink-subtle text-xs">{time}</span>;
  }
  return (
    <button
      className="shrink-0 rounded-xs text-ink-subtle text-xs underline-offset-2 outline-none hover:text-ink-muted hover:underline focus-visible:ring-2 focus-visible:ring-ring/30"
      onClick={() => value.actions.copyLink(message)}
      title="Copy link to message"
      type="button"
    >
      {time}
    </button>
  );
}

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
      {message.author._tag === "Member" ? (
        <MemberLink
          className="min-w-0 shrink-0 truncate font-medium text-ink text-label"
          memberId={message.author.memberId}
        >
          <MemberName memberId={message.author.memberId} name={name} />
        </MemberLink>
      ) : (
        <span className="min-w-0 shrink-0 truncate font-medium text-ink text-label">
          {name}
        </span>
      )}
      {speaker.isApp ? <AppBadge /> : null}
      {org === null ? null : (
        <span className="shrink-0 text-2xs text-ink-muted leading-3.5">
          {org.name}
        </span>
      )}
      <MessageTime
        label={
          withDay ? stampTime(message.sentAt, now) : chatClock(message.sentAt)
        }
        message={message}
      />
      {edited && message.editedAt !== null ? (
        <EditedMark at={message.editedAt} />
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
