import type { ExternalId } from "@avazal/schema/chat-ids";
import type { ChatMessage, SystemEvent } from "@avazal/schema/chat-message";
import { plainText } from "@avazal/schema/chat-rich-text";
import type { ComponentType, SVGProps } from "react";
import { memberName, speakerOf } from "@/chat/chat-directory";
import { chatClock } from "@/chat/chat-time";
import { systemSubject, systemText } from "@/chat/system-text";
import { useChatDirectory } from "@/components/chat/chat-context";
import {
  ArchiveIcon,
  HeadphonesIcon,
  InfoIcon,
  LockIcon,
  PencilIcon,
  PersonAddIcon,
  PersonLeftIcon,
  PinIcon,
  TopicIcon,
  TrashIcon,
} from "@/components/chat/chat-icons";
import { MemberLink, MemberName } from "@/components/chat/member-link";

const ICONS: Record<
  SystemEvent["_tag"],
  ComponentType<SVGProps<SVGSVGElement>>
> = {
  joined: PersonAddIcon,
  left: PersonLeftIcon,
  renamed: PencilIcon,
  topic: TopicIcon,
  purpose: TopicIcon,
  pinned: PinIcon,
  huddle: HeadphonesIcon,
  archived: ArchiveIcon,
  unarchived: ArchiveIcon,
  unpinned: PinIcon,
  converted: LockIcon,
  posting: LockIcon,
  tombstone: TrashIcon,
  unknown: InfoIcon,
};

function SystemLine({
  subject,
  subjectName,
  text,
}: {
  readonly subject: ExternalId | null;
  readonly subjectName: string;
  readonly text: string;
}) {
  if (subject === null || !text.startsWith(subjectName)) {
    return text;
  }
  return (
    <>
      <MemberLink className="font-medium text-ink-secondary" memberId={subject}>
        <MemberName memberId={subject} />
      </MemberLink>
      {text.slice(subjectName.length)}
    </>
  );
}

export function SystemRow({
  channel,
  message,
}: {
  readonly channel: string | null;
  readonly message: ChatMessage;
}) {
  const { members } = useChatDirectory();
  const event = message.system ?? {
    _tag: "unknown" as const,
    subtype: "message",
  };
  const Icon = ICONS[event._tag];
  const subject = systemSubject(event, message.author);
  const subjectName = subject === null ? "" : memberName(members, subject);
  return (
    <div className="flex h-7 shrink-0 items-center gap-2.5 px-6">
      <span className="flex w-5 shrink-0 justify-center text-ink-subtle">
        <Icon />
      </span>
      <span className="min-w-0 flex-1 truncate text-ink-muted text-xs">
        <SystemLine
          subject={systemSubject(event, message.author)}
          subjectName={subjectName}
          text={systemText(
            event,
            speakerOf(message.author, members).name,
            channel,
            members,
            plainText(message.content)
          )}
        />
      </span>
      <time
        className="shrink-0 text-2xs text-ink-subtle leading-3.5"
        dateTime={message.sentAt.toISOString()}
      >
        {chatClock(message.sentAt)}
      </time>
    </div>
  );
}
