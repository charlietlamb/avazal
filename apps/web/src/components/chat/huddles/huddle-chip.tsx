import type { Conversation, Huddle } from "@avazal/schema/chat/chat";
import { Avatar } from "@avazal/ui/components/avatar/avatar";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { useOpenLink } from "@/chat/connect/provider-links";
import { memberSpeaker } from "@/chat/directory/chat-directory";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

const MAX_FACES = 3;

const CHIP =
  "layout-end flex @max-sm/conversation-bar:hidden h-6 shrink-0 items-center gap-1.5 rounded-item bg-chip pr-1 pl-2 outline-none";

export function HuddleChip({
  conversation,
  huddle,
}: {
  readonly conversation: Conversation;
  readonly huddle: Huddle;
}) {
  const { capabilities, members } = useChatDirectory();
  const open = useOpenLink();
  const linkOut = capabilities?.linkOut ?? null;
  const content = (
    <>
      <span className="size-1.5 shrink-0 rounded-full bg-presence" />
      <span className="font-medium text-ink-body text-xs leading-4">
        Huddle
      </span>
      <Avatar.Stack className="@max-xl/conversation-bar:hidden" size={16}>
        {huddle.memberIds.slice(0, MAX_FACES).map((memberId) => (
          <ChatAvatar
            key={memberId}
            size="xs"
            speaker={memberSpeaker(members, memberId)}
          />
        ))}
      </Avatar.Stack>
    </>
  );
  const label = `Huddle in #${conversation.name}`;
  if (linkOut === null) {
    return (
      <span className={CHIP} title={label}>
        {content}
      </span>
    );
  }
  return (
    <button
      aria-label={`Join the huddle in #${conversation.name} in ${linkOut.label}`}
      className={cn(CHIP, "hover:bg-alpha-8", FOCUS_RING)}
      onClick={() => open(conversation.id)}
      title={`${label} · Join in ${linkOut.label}`}
      type="button"
    >
      {content}
    </button>
  );
}
