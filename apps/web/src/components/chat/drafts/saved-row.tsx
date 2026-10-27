import type { ConversationId } from "@avazal/schema/chat-ids";
import {
  ListRow,
  RowActions,
  RowLane,
  RowText,
} from "@avazal/ui/components/list-row";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { ConversationLane } from "@/components/chat/conversation-lane";

export function SavedRow({
  actions,
  conversationId,
  overlay,
  text,
  time,
  timeIcon,
}: {
  readonly actions: ReactNode;
  readonly conversationId: ConversationId;
  readonly overlay?: ReactNode;
  readonly text: string;
  readonly time: string;
  readonly timeIcon?: ReactNode;
}) {
  return (
    <ListRow className="gap-3">
      {overlay}
      <ConversationLane conversationId={conversationId} />
      <RowText>{text}</RowText>
      <RowLane
        className={cn(
          "w-35 text-xs tabular-nums leading-4 [&_svg]:size-3 [&_svg]:shrink-0 [&_svg]:text-ink-faint",
          timeIcon === undefined ? "text-ink-subtle" : "text-ink-muted"
        )}
      >
        {timeIcon}
        <span className="truncate">{time}</span>
      </RowLane>
      <RowActions className="w-37.5">{actions}</RowActions>
    </ListRow>
  );
}
