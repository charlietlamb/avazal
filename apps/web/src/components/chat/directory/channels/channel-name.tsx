import type { DirectoryChannel } from "@avazal/schema/chat/api/channels";
import { List } from "@avazal/ui/components/list/list";
import { cn } from "@avazal/ui/lib/utils";

const REVEAL_ON_ROW =
  "invisible group-hover/row:visible group-has-[[data-row-link]:focus-visible]/row:visible";

export function ChannelName({
  channel,
}: {
  readonly channel: DirectoryChannel;
}) {
  const { conversation } = channel;
  if (conversation.archived) {
    return (
      <List.Lane className="w-50">
        <span className="truncate font-medium text-ink-muted text-label leading-5">
          {conversation.name}
        </span>
        <span className="flex h-4 shrink-0 items-center rounded-tile bg-chip px-1.25 text-2xs text-ink-muted">
          Archived
        </span>
      </List.Lane>
    );
  }
  return (
    <List.Lane className="w-50 gap-2">
      <span className="truncate font-medium text-ink text-label leading-5">
        {conversation.name}
      </span>
      <span
        className={cn(
          "shrink-0 text-ink-muted text-xs leading-4",
          REVEAL_ON_ROW
        )}
      >
        View channel
      </span>
    </List.Lane>
  );
}
