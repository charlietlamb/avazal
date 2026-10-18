import type { Thread } from "@avazal/schema/mail";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { mailClient } from "@/mail/mail-queries";
import { summarize } from "@/mail/thread-summary";
import type { ViewId } from "@/mail/views";

export function ThreadRow({
  thread,
  view,
  selected,
}: {
  readonly thread: Thread;
  readonly view: ViewId;
  readonly selected: boolean;
}) {
  const summary = summarize(thread, mailClient.self, mailClient.now());
  const tone = summary.unread ? "text-ink" : "text-ink-secondary";
  return (
    <Link
      aria-current={selected ? "true" : undefined}
      className="flex flex-col gap-[3px] rounded-lg px-3 py-2.5 hover:bg-selected/60 aria-[current=true]:bg-selected"
      params={{ view, threadId: thread.id }}
      to="/mail/$view/$threadId"
    >
      <span className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2">
          <span
            className={cn(
              "size-1.5 shrink-0 rounded-full",
              summary.unread && "bg-unread"
            )}
          />
          <span
            className={cn("truncate font-medium text-[13px] leading-4", tone)}
          >
            {summary.name}
          </span>
        </span>
        <span className="shrink-0 text-ink-muted text-xs leading-4">
          {summary.time}
        </span>
      </span>
      <span className={cn("truncate pl-3.5 text-[13px] leading-[18px]", tone)}>
        {summary.subject}
      </span>
      <span className="truncate pl-3.5 text-ink-faint text-xs leading-4">
        {summary.snippet}
      </span>
    </Link>
  );
}
