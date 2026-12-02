import type { ConversationId } from "@avazal/schema/chat/ids";
import type { TaskPreview } from "@avazal/schema/chat/messages/message";
import { InlineRef } from "@avazal/ui/components/inline-ref/inline-ref";
import { TodoStatusIcon } from "@avazal/ui/components/todo-status/todo-status-icon";
import { ListChecksIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { taskPreviewTitle } from "@/chat/surfaces/task-preview";
import { useTaskPreviewLink } from "@/components/chat/blocks/use-task-preview-link";
import { taskStatus } from "@/tasks/todo-status";

export function TaskLinkPill({
  conversation,
  preview,
}: {
  readonly conversation: ConversationId;
  readonly preview: TaskPreview;
}) {
  const status = taskStatus(preview.task, preview.fields);
  return (
    <InlineRef
      render={
        <Link
          title={preview.url}
          {...useTaskPreviewLink(conversation, preview)}
        />
      }
    >
      {status === null ? (
        <InlineRef.Icon>
          <ListChecksIcon weight="bold" />
        </InlineRef.Icon>
      ) : (
        <TodoStatusIcon label={status.label} status={status.group} />
      )}
      <InlineRef.Label>{taskPreviewTitle(preview)}</InlineRef.Label>
    </InlineRef>
  );
}
