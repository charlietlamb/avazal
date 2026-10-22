import type {
  SmartLabel,
  ThreadRow as ThreadRowData,
} from "@avazal/schema/mail-ai";
import { cn } from "@avazal/ui/lib/utils";
import { memo } from "react";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import { ListRow } from "@/components/mail/list-row";
import {
  RescueActions,
  RescueActionsSpace,
  RowActions,
  RowActionsSpace,
} from "@/components/mail/row-actions";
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

type ActionKind = "row" | "rescue" | null;

const actionKind = (placeholder: boolean, view: MailView): ActionKind => {
  if (placeholder || isInFolder(view, "drafts")) {
    return null;
  }
  return isInFolder(view, "rescue") ? "rescue" : "row";
};

const ACTIONS = {
  row: { live: RowActions, space: RowActionsSpace },
  rescue: { live: RescueActions, space: RescueActionsSpace },
} as const;

const rowPreview = (thread: ThreadRowData, view: MailView) => {
  if (isInFolder(view, "drafts") && thread.draft) {
    return thread.draft.preview;
  }
  return thread.waiting ? `You: ${thread.snippet}` : thread.snippet;
};

function RowLead({
  placeholder,
  thread,
  view,
}: {
  readonly placeholder: boolean;
  readonly thread: ThreadRowData;
  readonly view: MailView;
}) {
  if (isInFolder(view, "rescue")) {
    return (
      <span
        aria-hidden
        className={cn(
          "size-1.5 shrink-0 rounded-full",
          thread.unread && "bg-unread"
        )}
      />
    );
  }
  const plain = placeholder || isInFolder(view, "drafts");
  return <RowSquare tab={plain ? null : thread.tab} />;
}

function RowTime({
  kind,
  now,
  thread,
  view,
}: {
  readonly kind: ActionKind;
  readonly now: Date;
  readonly thread: ThreadRowData;
  readonly view: MailView;
}) {
  const waitingList = isWaitingView(view);
  const late = waitingList && waitingTone(thread, now) === "attention";
  return (
    <span
      className={cn(
        "w-14 shrink-0 text-right text-xs leading-4",
        kind !== null && "group-hover/item:hidden",
        kind === "row" && "group-has-[[data-cursor]]/item:hidden",
        kind === "rescue" && "group-has-[[data-focused]]/item:hidden",
        late ? "text-attention" : "text-ink-faint"
      )}
    >
      {waitingList
        ? waitingElapsed(thread, now)
        : rowTime(thread.lastMessageAt, now)}
    </span>
  );
}

export const ThreadRow = memo(function ThreadRow({
  cursorShown,
  first = false,
  labels,
  now,
  photo = null,
  placeholder = false,
  selected,
  thread,
  view,
}: {
  readonly cursorShown: boolean;
  readonly first?: boolean;
  readonly labels: readonly SmartLabel[];
  readonly now: Date;
  readonly photo?: string | null;
  readonly placeholder?: boolean;
  readonly selected: boolean;
  readonly thread: ThreadRowData;
  readonly view: MailView;
}) {
  const tone = thread.unread ? "text-ink" : "text-ink-muted";
  const kind = actionKind(placeholder, view);
  const Live = kind === null ? null : ACTIONS[kind].live;
  const Space = kind === null ? null : ACTIONS[kind].space;
  return (
    <ListRow
      actions={Live === null ? null : <Live id={thread.id} />}
      className={kind === "rescue" ? "data-focused:pr-1.5" : undefined}
      cursorShown={cursorShown}
      design="row"
      first={first}
      go={placeholder ? null : { thread: thread.id }}
      id={thread.id}
      selected={selected}
      unread={thread.unread}
    >
      <RowLead placeholder={placeholder} thread={thread} view={view} />
      <ContactAvatar
        className="rounded-tile"
        email={thread.fromEmail}
        image={photo}
        name={senderName(thread.from, thread.fromEmail)}
        size="row"
      />
      <span
        className={cn(
          "w-40 shrink-0 truncate text-label leading-4",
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
            "shrink-0 font-medium text-label leading-4",
            thread.subject ? tone : "text-ink-subtle"
          )}
          dir="auto"
        >
          {thread.subject || "(no subject)"}
        </span>
        <span
          className="min-w-0 flex-1 truncate text-ink-faint text-label leading-4"
          dir="auto"
        >
          {rowPreview(thread, view)}
        </span>
      </span>
      <RowChip chip={rowChip(thread, view, labels, now)} />
      {Space === null ? null : <Space />}
      <RowTime kind={kind} now={now} thread={thread} view={view} />
    </ListRow>
  );
});
