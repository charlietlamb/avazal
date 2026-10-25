import type { ChatMessage, SystemEvent } from "@avazal/schema/chat-message";
import { plainText } from "@avazal/schema/chat-rich-text";
import type { ComponentType, SVGProps } from "react";
import { speakerOf } from "@/chat/chat-directory";
import { chatClock } from "@/chat/chat-time";
import { systemText } from "@/chat/system-text";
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
  const Icon = ICONS[event._tag];
  return (
    <div className="flex h-7 shrink-0 items-center gap-2.5 px-6">
      <span className="flex w-5 shrink-0 justify-center text-ink-subtle">
        <Icon />
      </span>
      <span className="min-w-0 flex-1 truncate text-ink-muted text-xs">
        {systemText(
          event,
          speakerOf(message.author, members).name,
          channel,
          members,
          plainText(message.content)
        )}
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
