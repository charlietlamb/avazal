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
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { messageSearchRefQuery } from "@/components/tasks/messages/message-search-ref-query";
import { RemoteMessagePreviewBody } from "@/components/tasks/messages/remote-message-preview-body";

const HOVER_MS = 400;

export function MessagePreview({
  children,
  refValue,
}: {
  readonly children: ReactElement;
  readonly refValue: TaskRef;
}) {
  const [hovered, setHovered] = useState(false);
  const { workspaceId, me } = useChatDirectory();
  const query = useQuery({
    ...messageSearchRefQuery(workspaceId, refValue.url, me),
    enabled: hovered && workspaceId !== null,
  });
  const message = query.data?.message;
  const ready =
    hovered &&
    query.fetchStatus === "idle" &&
    !query.isError &&
    message !== undefined &&
    message !== null;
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
          <RemoteMessagePreviewBody
            authors={query.data?.members ?? []}
            message={message}
          />
        </PreviewCardContent>
      ) : null}
    </PreviewCard>
  );
}
