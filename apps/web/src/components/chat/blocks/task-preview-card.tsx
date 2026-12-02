import type { ConversationId } from "@avazal/schema/chat/ids";
import type { TaskPreview } from "@avazal/schema/chat/messages/message";
import {
  type FieldValue,
  fieldWithRole,
  type TaskField,
} from "@avazal/schema/tasks/tasks";
import { localDateKey } from "@avazal/schema/time/zoned-time";
import { TodoStatusIcon } from "@avazal/ui/components/todo-status/todo-status-icon";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { ListChecksIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { localToday } from "@/calendar/layout/calendar-layout";
import { taskPreviewTitle } from "@/chat/surfaces/task-preview";
import { useTaskPreviewLink } from "@/components/chat/blocks/use-task-preview-link";
import {
  LINK_CARD,
  LINK_TEXT,
  LINK_TITLE,
} from "@/components/chat/files/attachment-source";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import {
  FieldView,
  type FieldViewContext,
} from "@/components/tasks/cells/field-view";
import { MessagePill, MORE } from "@/components/tasks/messages/message-refs";
import { useJumpToMessage } from "@/components/tasks/messages/use-jump-to-message";
import { browserTimeZone } from "@/lib/browser-time-zone";
import { isTaskDone } from "@/tasks/task-done";
import { taskStatus } from "@/tasks/todo-status";

const MAX_ROWS = 5;

const shownFields = (preview: TaskPreview) =>
  preview.fields
    .filter(
      (field) =>
        field.role !== "title" &&
        field.role !== "done" &&
        (preview.task.values[field.id]?._tag ?? "Empty") !== "Empty"
    )
    .slice(0, MAX_ROWS);

function MessageValue({
  done,
  value,
}: {
  readonly done: boolean;
  readonly value: FieldValue & { readonly _tag: "Refs" };
}) {
  const jump = useJumpToMessage();
  const [first, ...rest] = value.refs;
  if (first === undefined) {
    return null;
  }
  return (
    <>
      <button
        className="flex min-w-0 rounded-tile outline-none focus-visible:inset-ring focus-visible:inset-ring-ink-muted"
        onClick={(event) => jump(first, event.metaKey || event.ctrlKey)}
        type="button"
      >
        <MessagePill done={done} refValue={first} />
      </button>
      {rest.length === 0 ? null : <span className={MORE}>+{rest.length}</span>}
    </>
  );
}

function PreviewValue({
  context,
  field,
  value,
}: {
  readonly context: FieldViewContext;
  readonly field: TaskField;
  readonly value: FieldValue | undefined;
}) {
  return value?._tag === "Refs" ? (
    <MessageValue done={context.faint} value={value} />
  ) : (
    <FieldView context={context} field={field} value={value} />
  );
}

export function TaskPreviewCard({
  conversation,
  preview,
}: {
  readonly conversation: ConversationId;
  readonly preview: TaskPreview;
}) {
  const { now } = useChatDirectory();
  const link = useTaskPreviewLink(conversation, preview);
  const done = isTaskDone(preview.task, fieldWithRole(preview.fields, "done"));
  const status = taskStatus(preview.task, preview.fields);
  const rows = shownFields(preview);
  const context = {
    done,
    faint: done,
    place: "sheet" as const,
    today: localDateKey(localToday(now, browserTimeZone())),
  };
  return (
    <div className={cn(LINK_CARD, "relative gap-0 p-0 hover:bg-alpha-2")}>
      <Link
        className={cn(
          "flex min-w-0 items-center gap-3 rounded-md p-3 outline-none after:absolute after:inset-0 after:rounded-md",
          FOCUS_RING
        )}
        {...link}
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-alpha-4 text-ink-muted">
          {status === null ? (
            <ListChecksIcon aria-hidden className="size-4.5" />
          ) : (
            <TodoStatusIcon label={status.label} status={status.group} />
          )}
        </span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span
            className={cn(
              LINK_TITLE,
              "truncate",
              done && "text-ink-muted line-through"
            )}
          >
            {taskPreviewTitle(preview)}
          </span>
          {preview.sourceTitle === null ? null : (
            <span className={cn(LINK_TEXT, "truncate")}>
              Item in {preview.sourceTitle}
            </span>
          )}
        </span>
      </Link>
      {rows.length === 0 ? null : (
        <dl className="flex flex-col border-border-subtle border-t px-3 py-2">
          {rows.map((field) => (
            <div className="flex min-h-7 items-center gap-3" key={field.id}>
              <dt className="w-28 shrink-0 truncate text-ink-faint text-label">
                {field.name}
              </dt>
              <dd className="relative z-10 flex min-w-0 flex-1 items-center gap-1.5">
                <PreviewValue
                  context={context}
                  field={field}
                  value={preview.task.values[field.id]}
                />
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
