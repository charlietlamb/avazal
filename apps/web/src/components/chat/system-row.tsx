import type { ExternalId } from "@avazal/schema/chat-ids";
import type { ChatMessage, SystemEvent } from "@avazal/schema/chat-message";
import { plainText } from "@avazal/schema/chat-rich-text";
import { type ComponentType, Fragment, type SVGProps } from "react";
import { speakerOf } from "@/chat/chat-directory";
import {
  type SystemPart,
  systemParts,
  systemSubject,
} from "@/chat/system-text";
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
import { PILL, SystemPill } from "@/components/chat/system-pill";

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

const EMPHASIS = "font-medium text-ink-body";

function SystemLine({
  parts,
  subject,
}: {
  readonly parts: readonly SystemPart[];
  readonly subject: ExternalId | null;
}) {
  return parts.map((part, index) => {
    const key = `${part.kind}:${index}`;
    if (part.kind === "text") {
      return <Fragment key={key}>{part.text}</Fragment>;
    }
    return part.kind === "subject" && subject !== null ? (
      <MemberLink className={EMPHASIS} key={key} memberId={subject}>
        <MemberName memberId={subject} />
      </MemberLink>
    ) : (
      <span className={EMPHASIS} key={key}>
        {part.text}
      </span>
    );
  });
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
  return (
    <SystemPill at={message.sentAt}>
      <span className={PILL}>
        <span className="flex shrink-0 text-icon [&_svg]:size-3.5">
          <Icon />
        </span>
        <span className="min-w-0 truncate">
          <SystemLine
            parts={systemParts(
              event,
              speakerOf(message.author, members).name,
              channel,
              members,
              plainText(message.content)
            )}
            subject={systemSubject(event, message.author)}
          />
        </span>
      </span>
    </SystemPill>
  );
}
