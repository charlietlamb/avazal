import { ExternalId } from "@avazal/schema/chat/ids";
import { AvatarStack } from "@avazal/ui/components/avatar/avatar-stack";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { memberName, memberSpeaker } from "@/chat/directory/chat-directory";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { ProviderMark } from "@/components/chat/sources/provider-mark";
import type { CanvasEditor } from "@/documents/canvas/canvas-activity";

const SHOWN = 3;

function SlackBadge() {
  return (
    <span className="absolute -right-0.5 -bottom-0.5 flex size-3 items-center justify-center rounded-sm bg-raised text-icon ring-1 ring-panel [&_svg]:size-2">
      <ProviderMark provider="slack" />
    </span>
  );
}

export function CanvasPeople({
  editing,
  people,
}: {
  readonly editing: readonly CanvasEditor[];
  readonly people: readonly CanvasEditor[];
}) {
  const { members } = useChatDirectory();
  if (people.length === 0) {
    return null;
  }
  const active = new Set(editing.map(({ memberId }) => memberId));
  const extra = people.length - SHOWN;
  const names = people.map(({ memberId }) => memberName(members, memberId));
  return (
    <Popover>
      <PopoverTrigger
        aria-label={`In this canvas: ${names.join(", ")}`}
        className="mr-2 flex shrink-0 items-center gap-1 rounded-control outline-none focus-visible:outline-2 focus-visible:outline-ring"
      >
        <AvatarStack size={20}>
          {people.slice(0, SHOWN).map(({ memberId }) => (
            <span className="relative" key={memberId}>
              <ChatAvatar
                size="sm"
                speaker={memberSpeaker(members, ExternalId.make(memberId))}
              />
              <SlackBadge />
            </span>
          ))}
        </AvatarStack>
        {extra > 0 ? (
          <span className="font-medium text-ink-muted text-xs">+{extra}</span>
        ) : null}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-55 p-1">
        <ul>
          {people.map(({ memberId }, index) => (
            <li className="flex h-7 items-center gap-2 px-2" key={memberId}>
              <ChatAvatar
                size="xs"
                speaker={memberSpeaker(members, ExternalId.make(memberId))}
              />
              <span className="min-w-0 flex-1 truncate text-ink-body text-label leading-4">
                {names[index]}
              </span>
              <span className="shrink-0 text-ink-faint text-xs">
                {active.has(memberId) ? "Editing in Slack" : "In Slack"}
              </span>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
