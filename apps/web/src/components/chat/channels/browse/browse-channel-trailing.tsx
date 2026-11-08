import type { DirectoryChannel } from "@avazal/schema/chat/api/channels";
import { CheckIcon } from "@/components/chat/chat-icons";
import { JoinButton } from "@/components/chat/directory/channels/join-button";

export function Trailing({
  channel,
  joining,
  onJoin,
}: {
  readonly channel: DirectoryChannel;
  readonly joining: boolean;
  readonly onJoin: () => void;
}) {
  if (channel.conversation.archived) {
    return null;
  }
  if (channel.joined) {
    return (
      <span className="flex size-4.5 items-center justify-center">
        <CheckIcon className="size-3 text-icon" />
      </span>
    );
  }
  return (
    <JoinButton
      joining={joining}
      onJoin={(event) => {
        event.stopPropagation();
        onJoin();
      }}
    />
  );
}
