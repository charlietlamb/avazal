import type {
  SmartLabel,
  ThreadRow as ThreadRowData,
} from "@avazal/schema/mail-ai";
import { cn } from "@avazal/ui/lib/utils";
import { memo } from "react";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import { ListRow } from "@/components/mail/list-row";
import { RowChip } from "@/components/mail/row-chip";
import { RowSquare } from "@/components/mail/row-square";
import { senderName } from "@/mail/addresses";
import { isWaitingView } from "@/mail/list-items";
import { rowTime } from "@/mail/mail-time";
import { isInFolder, type MailView } from "@/mail/mail-view";
import { rowChip, waitingElapsed, waitingTone } from "@/mail/row-chip";

const senderLabel = (thread: ThreadRowData, view: MailView) => {
  const name = senderName(thread.from, thread.fromEmail);
  const toThem =
    (thread.waiting !== undefined && !isWaitingView(view)) ||
    (isInFolder(view, "drafts") && thread.draft !== undefined);
  return toThem ? `To ${name}` : name;
};

const rowPreview = (thread: ThreadRowData, view: MailView) => {
  if (isInFolder(view, "drafts") && thread.draft) {
    return thread.draft.preview;
  }
  return thread.waiting ? `You: ${thread.snippet}` : thread.snippet;
};

export const ThreadRow = memo(function ThreadRow({
  cursorShown,
  labels,
  now,
  photo = null,
  placeholder = false,
  selected,
  thread,
  view,
}: {
  readonly cursorShown: boolean;
  readonly labels: readonly SmartLabel[];
  readonly now: Date;
  readonly photo?: string | null;
  readonly placeholder?: boolean;
  readonly selected: boolean;
  readonly thread: ThreadRowData;
  readonly view: MailView;
}) {
  const tone = thread.unread ? "text-ink" : "text-ink-muted";
  const waitingList = isWaitingView(view);
  const rescue = isInFolder(view, "rescue");
  const folder = isInFolder(view, "drafts") || rescue;
  return (
    <ListRow
      cursorShown={cursorShown}
      design="row"
      go={placeholder ? null : { thread: thread.id }}
      id={thread.id}
      selected={selected}
    >
      {rescue ? (
        <span
          aria-hidden
          className={cn(
            "size-1.5 shrink-0 rounded-full",
            thread.unread && "bg-unread"
          )}
        />
      ) : (
        <RowSquare tab={folder || placeholder ? null : thread.tab} />
      )}
      <ContactAvatar
        className="rounded-[4px]"
        email={thread.fromEmail}
        image={photo}
        name={senderName(thread.from, thread.fromEmail)}
        size="row"
      />
      <span
        className={cn(
          "w-40 shrink-0 truncate text-[13px] leading-4",
          thread.unread ? "font-semibold" : "font-medium",
          tone
        )}
        dir="auto"
      >
        {senderLabel(thread, view)}
      </span>
      <span className="flex min-w-0 flex-1 gap-1.5 overflow-clip">
        <span
          className={cn(
            "shrink-0 font-medium text-[13px] leading-4",
            thread.subject ? tone : "text-ink-subtle"
          )}
          dir="auto"
        >
          {thread.subject || "(no subject)"}
        </span>
        <span
          className="min-w-0 flex-1 truncate text-[13px] text-ink-faint leading-4"
          dir="auto"
        >
          {rowPreview(thread, view)}
        </span>
      </span>
      <RowChip chip={rowChip(thread, view, labels, now)} />
      <span
        className={cn(
          "w-14 shrink-0 text-right text-xs leading-4",
          waitingList && waitingTone(thread, now) === "attention"
            ? "text-attention"
            : "text-ink-faint"
        )}
      >
        {waitingList
          ? waitingElapsed(thread, now)
          : rowTime(thread.lastMessageAt, now)}
      </span>
    </ListRow>
  );
});
