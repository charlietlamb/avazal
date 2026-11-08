import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { clock12 } from "@avazal/ui/lib/time/time-label";
import { cn } from "@avazal/ui/lib/utils";
import { memberSpeaker } from "@/chat/directory/chat-directory";
import { membershipSummary } from "@/chat/messages/system-text";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { MemberLink } from "@/components/chat/members/member-link";
import { MemberName } from "@/components/chat/members/member-name";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { PILL, SystemPill } from "@/components/chat/stream/system/system-pill";

const MAX_FACES = 3;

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
