import type {
  ChatMessage,
  SystemEvent,
} from "@avazal/schema/chat/messages/message";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import type { ComponentType, SVGProps } from "react";
import { speakerOf } from "@/chat/directory/chat-directory";
import { systemParts, systemSubject } from "@/chat/messages/system-text";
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
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { LiveHuddleRow } from "@/components/chat/stream/system/live-huddle-row";
import { SystemLine } from "@/components/chat/stream/system/system-line";
import { PILL, SystemPill } from "@/components/chat/stream/system/system-pill";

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
  if (event._tag === "huddle" && event.endedAt === null) {
    return <LiveHuddleRow event={event} message={message} />;
  }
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
