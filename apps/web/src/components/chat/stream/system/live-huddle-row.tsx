import type {
  ChatMessage,
  SystemEvent,
} from "@avazal/schema/chat/messages/message";
import { Button } from "@avazal/ui/components/buttons/button";
import { useOpenLink } from "@/chat/connect/provider-links";
import { liveHuddleText } from "@/chat/messages/system-text";
import { HeadphonesIcon } from "@/components/chat/chat-icons";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { SystemPill } from "@/components/chat/stream/system/system-pill";

export function LiveHuddleRow({
  event,
  message,
}: {
  readonly event: Extract<SystemEvent, { _tag: "huddle" }>;
  readonly message: ChatMessage;
}) {
  const { capabilities, members } = useChatDirectory();
  const open = useOpenLink();
  const linkOut = capabilities?.linkOut ?? null;
  return (
    <SystemPill at={message.sentAt}>
      <span className="flex h-6 w-8 shrink-0 items-center justify-center text-ink-faint [&_svg]:size-4">
        <HeadphonesIcon />
      </span>
      <span className="min-w-0 truncate text-ink-muted text-label leading-4.5 tracking-control">
        {liveHuddleText(event.memberIds, members)}
      </span>
      {linkOut === null ? null : (
        <Button
          aria-label={`Join the huddle in ${linkOut.label}`}
          className="rounded-item bg-tab-active px-2.5 text-ink hover:bg-alpha-8"
          onClick={() => open(message.conversationId)}
          size="compact-sm"
          variant="ghost"
        >
          Join
        </Button>
      )}
    </SystemPill>
  );
}
