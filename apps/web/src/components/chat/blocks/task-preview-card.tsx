import type { ConversationId } from "@avazal/schema/chat/ids";
import type { TaskPreview } from "@avazal/schema/chat/messages/message";
import { fieldWithRole } from "@avazal/schema/tasks/tasks";
import { localDateKey } from "@avazal/schema/time/zoned-time";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { ListChecksIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { localToday } from "@/calendar/layout/calendar-layout";
import {
  taskPreviewSearch,
  taskPreviewTitle,
} from "@/chat/surfaces/task-preview";
import {
  LINK_CARD,
  LINK_TEXT,
  LINK_TITLE,
} from "@/components/chat/files/attachment-source";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { FieldView } from "@/components/tasks/cells/field-view";
import { browserTimeZone } from "@/lib/browser-time-zone";
import { isTaskDone } from "@/tasks/task-done";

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

export function TaskPreviewCard({
  conversation,
  preview,
}: {
  readonly conversation: ConversationId;
  readonly preview: TaskPreview;
}) {
  const { now } = useChatDirectory();
  const done = isTaskDone(preview.task, fieldWithRole(preview.fields, "done"));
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
        search={taskPreviewSearch(conversation, preview)}
        to="."
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-alpha-4 text-ink-muted [&_svg]:size-4.5">
          <ListChecksIcon />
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
                <FieldView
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
