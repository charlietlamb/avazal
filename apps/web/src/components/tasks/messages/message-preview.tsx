import type { TaskRef } from "@avazal/schema/tasks/tasks";
import {
  PreviewCard,
  PreviewCardContent,
  PreviewCardTrigger,
} from "@avazal/ui/components/overlays/preview-card";
import { FLOATING_SURFACE } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { type ReactElement, useState } from "react";
import { MessagePreviewBody } from "@/components/tasks/messages/message-preview-body";
import { useMessagePreviewSource } from "@/components/tasks/messages/use-message-preview-source";

const HOVER_MS = 400;

export function MessagePreview({
  children,
  refValue,
}: {
  readonly children: ReactElement;
  readonly refValue: TaskRef;
}) {
  const [hovered, setHovered] = useState(false);
  const { conversation, messageId, query } = useMessagePreviewSource(
    refValue,
    hovered
  );
  const message = query.data;
  const ready =
    hovered &&
    (message !== undefined ||
      query.isError ||
      conversation === undefined ||
      messageId === null);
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
          <MessagePreviewBody conversation={conversation} message={message} />
        </PreviewCardContent>
      ) : null}
    </PreviewCard>
  );
}
