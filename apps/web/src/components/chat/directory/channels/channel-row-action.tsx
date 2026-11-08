import type { DirectoryChannel } from "@avazal/schema/chat/api/channels";
import { cn } from "@avazal/ui/lib/utils";
import { SmallCheckIcon } from "@/components/chat/chat-icons";
import {
  JoinButton,
  ROW_ACTION,
} from "@/components/chat/directory/channels/join-button";

export function RowAction({
  channel,
  joining,
  onJoin,
}: {
  readonly channel: DirectoryChannel;
  readonly joining: boolean;
  readonly onJoin: () => void;
}) {
  if (channel.conversation.archived) {
    return (
      <span className={cn(ROW_ACTION, "px-2.5 text-ink-muted")}>View</span>
    );
  }
  if (channel.joined) {
    return (
      <span className={cn(ROW_ACTION, "gap-1.25 px-2.5 text-ink-muted")}>
        <SmallCheckIcon className="size-2.75" />
        Joined
      </span>
    );
  }
  return <JoinButton joining={joining} onJoin={onJoin} />;
}
