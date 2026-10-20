import type {
  SmartLabel,
  SmartLabelId,
  ThreadRow as ThreadRowData,
} from "@avazal/schema/mail-ai";
import { cn } from "@avazal/ui/lib/utils";
import { memo } from "react";
import { ListRow } from "@/components/mail/list-row";
import { RowDraftTag } from "@/components/mail/row-draft-tag";
import { RowLabels } from "@/components/mail/row-labels";
import { RowSortingTag } from "@/components/mail/row-sorting-tag";
import { senderName } from "@/mail/addresses";
import { daysBetween, listTime } from "@/mail/mail-time";
import { appliedLabels } from "@/mail/thread-labels";

const rowTime = (thread: ThreadRowData, now: Date) =>
  thread.waiting
    ? `${daysBetween(thread.waiting.since, now)}d`
    : listTime(thread.lastMessageAt, now);

export const ThreadRow = memo(function ThreadRow({
  cursorShown,
  hiddenLabel,
  labels,
  now,
  placeholder = false,
  selected,
  thread,
}: {
  readonly cursorShown: boolean;
  readonly hiddenLabel: SmartLabelId | null;
  readonly labels: readonly SmartLabel[];
  readonly now: Date;
  readonly placeholder?: boolean;
  readonly selected: boolean;
  readonly thread: ThreadRowData;
}) {
  const tone = thread.unread ? "text-ink" : "text-ink-secondary";
  const sender = senderName(thread.from, thread.fromEmail);
  const shown = appliedLabels(thread.labels, labels).filter(
    (label) => label.id !== hiddenLabel
  );
  return (
    <ListRow
      cursorShown={cursorShown}
      go={placeholder ? null : { thread: thread.id }}
      id={thread.id}
      selected={selected}
    >
      <span className="flex h-4 items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2">
          <span
            className={cn(
              "size-1.5 shrink-0 rounded-full",
              thread.unread && "bg-unread"
            )}
          />
          <span
            className={cn("truncate font-medium text-[13px] leading-4", tone)}
            dir="auto"
          >
            {sender}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <RowSortingTag sorting={thread.sorting === true} />
          <RowDraftTag draft={thread.draft} />
          <RowLabels labels={shown} />
          <span className="min-w-10 text-right text-ink-muted text-xs tabular-nums leading-4">
            {rowTime(thread, now)}
          </span>
        </span>
      </span>
      <span
        className={cn(
          "max-w-full self-start truncate pl-3.5 text-[13px] leading-[18px]",
          thread.subject ? tone : "text-ink-faint"
        )}
        dir="auto"
      >
        {thread.subject || "(no subject)"}
      </span>
      <span
        className="max-w-full self-start truncate pl-3.5 text-ink-faint text-xs leading-4"
        dir="auto"
      >
        {thread.snippet}
      </span>
    </ListRow>
  );
});
