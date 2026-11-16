import type { ConversationId } from "@avazal/schema/chat/ids";
import type { TaskPreview } from "@avazal/schema/chat/messages/message";
import { Pill } from "@avazal/ui/components/pill/pill";
import { pillClass } from "@avazal/ui/lib/pill";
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
    <Link
      className={pillClass({ variant: "inline" }, "max-w-[min(100%,20rem)]")}
      title={preview.url}
      {...useTaskPreviewLink(conversation, preview)}
    >
      <Pill.Icon render={<ListChecksIcon weight="bold" />} />
      <Pill.Label>{taskPreviewTitle(preview)}</Pill.Label>
    </Link>
  );
}
