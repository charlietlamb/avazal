import type { TaskRef } from "@avazal/schema/tasks/tasks";
import {
  PreviewCard,
  PreviewCardContent,
  PreviewCardTrigger,
} from "@avazal/ui/components/overlays/preview-card";
import { FLOATING_SURFACE } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { type ReactElement, useState } from "react";
import { repliesQuery } from "@/chat/data/chat-queries";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { MessagePreviewBody } from "@/components/tasks/messages/message-preview-body";
import { useLinkedMessage } from "@/components/tasks/messages/use-linked-message";

const HOVER_MS = 400;

/* The card opens only once the message is read, so it never grows in empty. */
export function MessagePreview({
  children,
  refValue,
}: {
  readonly children: ReactElement;
  readonly refValue: TaskRef;
}) {
  const [hovered, setHovered] = useState(false);
  const { workspaceId } = useChatDirectory();
  const { conversation, messageId } = useLinkedMessage(refValue);
  const thread = useQuery({
    ...repliesQuery(workspaceId, conversation?.id ?? null, messageId),
    enabled: hovered,
  }).data;
  const ready = hovered && thread !== undefined && conversation !== undefined;
  return (
    <PreviewCard onOpenChange={setHovered} open={ready}>
      <PreviewCardTrigger delay={HOVER_MS} render={children} />
      {ready ? (
        <PreviewCardContent
          align="start"
          className={cn(FLOATING_SURFACE, "rounded-md p-0")}
          data-design="todo-message-preview"
          side="bottom"
          sideOffset={4}
        >
          <MessagePreviewBody
            channel={conversation.name ?? ""}
            thread={thread}
          />
        </PreviewCardContent>
      ) : null}
    </PreviewCard>
  );
}
