import type { Conversation, Huddle } from "@avazal/schema/chat/chat";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { useOpenLink } from "@/chat/connect/provider-links";
import { memberSpeaker } from "@/chat/directory/chat-directory";
import { HeadphonesIcon } from "@/components/chat/chat-icons";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

const MAX_FACES = 3;

export function HuddleChip({
  conversation,
  huddle,
}: {
  readonly conversation: Conversation;
  readonly huddle: Huddle;
}) {
  const { capabilities, members } = useChatDirectory();
  const open = useOpenLink();
  return (
    <span
      className="mr-1.5 flex @max-sm/conversation-bar:hidden h-6 shrink-0 items-center gap-2 rounded-sm border border-border bg-background pr-0.5 pl-2"
      title={`Huddle in #${conversation.name}`}
    >
      <HeadphonesIcon className="size-3 text-icon" />
      <span className="@max-xl/conversation-bar:hidden text-ink-secondary text-xs">
        Huddle in #{conversation.name}
      </span>
      <span className="flex @max-xl/conversation-bar:hidden">
        {huddle.memberIds.slice(0, MAX_FACES).map((memberId) => (
          <ChatAvatar
            className="ring-2 ring-background"
            key={memberId}
            size="xs"
            speaker={memberSpeaker(members, memberId)}
          />
        ))}
      </span>
      {capabilities?.linkOut ? (
        <button
          className={cn(
            "flex h-5 items-center rounded-item px-1.5 font-medium text-ink text-xs shadow-line outline-none hover:bg-alpha-4",
            FOCUS_RING
          )}
          onClick={() => open(conversation.id)}
          type="button"
        >
          Join ↗
        </button>
      ) : null}
    </span>
  );
}
