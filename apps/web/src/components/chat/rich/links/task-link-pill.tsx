import type { ConversationId } from "@avazal/schema/chat/ids";
import type { TaskPreview } from "@avazal/schema/chat/messages/message";
import { InlineRef } from "@avazal/ui/components/inline-ref/inline-ref";
import { ListChecksIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { taskPreviewTitle } from "@/chat/surfaces/task-preview";
import { useTaskPreviewLink } from "@/components/chat/blocks/use-task-preview-link";

export function TaskLinkPill({
  conversation,
  preview,
}: {
  readonly conversation: ConversationId;
  readonly preview: TaskPreview;
}) {
  return (
    <InlineRef
      render={
        <Link
          title={preview.url}
          {...useTaskPreviewLink(conversation, preview)}
        />
      }
    >
      <InlineRef.Icon>
        <ListChecksIcon weight="bold" />
      </InlineRef.Icon>
      <InlineRef.Label>{taskPreviewTitle(preview)}</InlineRef.Label>
    </InlineRef>
  );
}
