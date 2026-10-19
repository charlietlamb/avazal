import type {
  SmartLabel,
  ThreadRow as ThreadRowData,
} from "@avazal/schema/mail-ai";
import { cn } from "@avazal/ui/lib/utils";
import { ListRow } from "@/components/mail/list-row";
import { RowDraftTag } from "@/components/mail/row-draft-tag";
import { RowLabels } from "@/components/mail/row-labels";
import { RowSortingTag } from "@/components/mail/row-sorting-tag";
import { senderName } from "@/mail/addresses";
import { daysBetween, listTime } from "@/mail/mail-time";

const rowTime = (thread: ThreadRowData, now: Date) =>
  thread.waiting
    ? `${daysBetween(thread.waiting.since, now)}d`
    : listTime(thread.lastMessageAt, now);

export function ThreadRow({
  focused,
  labels,
  thread,
  now,
  selected,
}: {
  readonly focused: boolean;
  readonly labels: readonly SmartLabel[];
  readonly thread: ThreadRowData;
  readonly now: Date;
  readonly selected: boolean;
}) {
  const tone = thread.unread ? "text-ink" : "text-ink-secondary";
  return (
    <ListRow
      focused={focused}
      go={{ thread: thread.id }}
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
          >
            {senderName(thread.from, thread.fromEmail)}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <RowSortingTag sorting={thread.sorting === true} />
          <RowDraftTag draft={thread.draft} />
          <RowLabels labels={labels} />
          <span className="text-ink-muted text-xs tabular-nums leading-4">
            {rowTime(thread, now)}
          </span>
        </span>
      </span>
      <span className={cn("truncate pl-3.5 text-[13px] leading-[18px]", tone)}>
        {thread.subject || "(no subject)"}
      </span>
      <span className="truncate pl-3.5 text-ink-faint text-xs leading-4">
        {thread.snippet}
      </span>
    </ListRow>
  );
}
