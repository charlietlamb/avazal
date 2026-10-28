import type { ExternalId } from "@avazal/schema/chat-ids";
import type { ChatMessage, SystemEvent } from "@avazal/schema/chat-message";
import { plainText } from "@avazal/schema/chat-rich-text";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/popover";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { clock12 } from "@avazal/ui/lib/time-label";
import { cn } from "@avazal/ui/lib/utils";
import {
  type ComponentType,
  Fragment,
  type ReactNode,
  type SVGProps,
} from "react";
import { memberSpeaker, speakerOf } from "@/chat/chat-directory";
import {
  membershipSummary,
  type SystemPart,
  systemParts,
  systemSubject,
} from "@/chat/system-text";
import { ChatAvatar } from "@/components/chat/chat-avatar";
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

const ROW = "flex min-h-8 shrink-0 items-center gap-2 px-6 py-1";
const PILL =
  "flex h-6 min-w-0 items-center gap-1.5 rounded-sm bg-alpha-4 pr-2 pl-1.5 text-ink-faint text-xs ring-1 ring-border-subtle ring-inset";
const MAX_FACES = 3;

function StampTime({ at }: { readonly at: Date }) {
  return (
    <time
      className="shrink-0 text-2xs text-ink-subtle tabular-nums"
      dateTime={at.toISOString()}
    >
      {clock12(at)}
    </time>
  );
}

function SystemPill({
  at,
  children,
}: {
  readonly at: Date;
  readonly children: ReactNode;
}) {
  return (
    <div className={ROW}>
      {children}
      <StampTime at={at} />
    </div>
  );
}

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

const changesOf = (messages: readonly ChatMessage[]) =>
  messages.flatMap((message) => {
    const event = message.system;
    if (event?._tag === "joined") {
      return [{ memberId: event.memberId, joined: true, at: message.sentAt }];
    }
    return event?._tag === "left"
      ? [{ memberId: event.memberId, joined: false, at: message.sentAt }]
      : [];
  });

export function MembershipRow({
  messages,
}: {
  readonly messages: readonly ChatMessage[];
}) {
  const { members } = useChatDirectory();
  const changes = changesOf(messages);
  const last = messages.at(-1);
  if (last === undefined) {
    return null;
  }
  const { subject, verb } = membershipSummary(changes, members);
  const faces = [...new Set(changes.map((change) => change.memberId))].slice(
    0,
    MAX_FACES
  );
  const allLeft = changes.every((change) => !change.joined);
  const faceStack = (
    <span className={cn("flex shrink-0", allLeft && "opacity-55")}>
      {faces.map((memberId, index) => (
        <ChatAvatar
          className={cn("ring-[1.5px] ring-panel", index > 0 && "-ml-0.75")}
          key={memberId}
          size="xs"
          speaker={memberSpeaker(members, memberId)}
        />
      ))}
    </span>
  );
  const only = faces.length === 1 ? faces[0] : undefined;
  if (only !== undefined) {
    return (
      <SystemPill at={last.sentAt}>
        <span className={cn(PILL, "pl-1")}>
          {faceStack}
          <MemberLink
            className="min-w-0 truncate font-medium text-ink-body"
            memberId={only}
          >
            <MemberName memberId={only} />
          </MemberLink>
          <span className="shrink-0">{verb}</span>
        </span>
      </SystemPill>
    );
  }
  return (
    <SystemPill at={last.sentAt}>
      <Popover>
        <PopoverTrigger
          className={cn(
            PILL,
            `pl-1 outline-none transition-colors hover:bg-chip hover:ring-tab-edge ${FOCUS_RING} data-popup-open:bg-chip data-popup-open:ring-tab-edge`
          )}
          delay={150}
          openOnHover
        >
          {faceStack}
          <span className="min-w-0 truncate font-medium text-ink-body">
            {subject}
          </span>
          <span className="shrink-0">{verb}</span>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          aria-label="Membership activity"
          className="flex w-67 flex-col p-1"
        >
          {changes.map((change) => (
            <MemberLink
              className="flex h-7 items-center gap-2 rounded-sm px-2 font-medium text-label leading-4 outline-none hover:bg-menu-selected focus-visible:bg-menu-selected"
              key={`${change.memberId}:${change.at.getTime()}`}
              memberId={change.memberId}
            >
              <ChatAvatar
                size="xs"
                speaker={memberSpeaker(members, change.memberId)}
              />
              <MemberName
                className="min-w-0 flex-1 truncate text-ink-menu"
                memberId={change.memberId}
              />
              <span className="shrink-0 font-normal text-2xs text-ink-muted tabular-nums leading-3.5">
                {change.joined ? "joined" : "left"} {clock12(change.at)}
              </span>
            </MemberLink>
          ))}
        </PopoverContent>
      </Popover>
    </SystemPill>
  );
}
