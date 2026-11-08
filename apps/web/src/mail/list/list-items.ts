import type { ComposeDraft, ThreadRow } from "@avazal/schema/mail/ai";
import type { ScheduledSend } from "@avazal/schema/mail/api/outbox";
import { dayKey, dayLabel } from "@avazal/ui/lib/time/time-label";
import { isLabelView, isTabView, type MailView } from "@/mail/state/mail-view";

export type ListRow =
  | { readonly kind: "thread"; readonly id: string; readonly thread: ThreadRow }
  | {
      readonly kind: "draft";
      readonly id: string;
      readonly draft: ComposeDraft;
    }
  | {
      readonly kind: "scheduled";
      readonly id: string;
      readonly send: ScheduledSend;
    };

export interface ListHeading {
  readonly id: string;
  readonly kind: "heading";
  readonly label: string;
  readonly note: string | null;
  readonly tone: "plain" | "attention";
}

export type ListItem = ListRow | ListHeading;

const FIRST_HEADING_HEIGHT = 28;
const FIRST_FOLDER_HEADING_HEIGHT = 32;
const HEADING_HEIGHT = 40;
const ROW_HEIGHT = 36;

const HOUR_MS = 3_600_000;
const OVERDUE_FACTOR = 2;

const rowAt = (row: ListRow) => {
  switch (row.kind) {
    case "thread":
      return row.thread.lastMessageAt;
    case "draft":
      return row.draft.updatedAt;
    default:
      return row.send.sendAt;
  }
};

const waitingSince = (row: ListRow) =>
  row.kind === "thread" && row.thread.waiting
    ? row.thread.waiting.since.getTime()
    : rowAt(row).getTime();

export const isWaitingView = (view: MailView) =>
  isTabView(view) && view.tab === "waiting";

export const isOverdue = (thread: ThreadRow, now: Date) => {
  const typical = thread.waiting?.typicalReplyHours ?? null;
  return (
    thread.waiting !== undefined &&
    typical !== null &&
    now.getTime() - thread.waiting.since.getTime() >
      typical * HOUR_MS * OVERDUE_FACTOR
  );
};

export const orderedRows = (
  view: MailView,
  threads: readonly ThreadRow[],
  drafts: readonly ComposeDraft[],
  sends: readonly ScheduledSend[]
): readonly ListRow[] => {
  const rows: ListRow[] = [
    ...drafts.map((draft) => ({ kind: "draft" as const, id: draft.id, draft })),
    ...threads.map((thread) => ({
      kind: "thread" as const,
      id: thread.id,
      thread,
    })),
    ...sends.map((send) => ({ kind: "scheduled" as const, id: send.id, send })),
  ];
  if (sends.length > 0) {
    return rows.toSorted(
      (left, right) => rowAt(left).getTime() - rowAt(right).getTime()
    );
  }
  if (isWaitingView(view)) {
    return rows.toSorted(
      (left, right) => waitingSince(left) - waitingSince(right)
    );
  }
  return rows.toSorted(
    (left, right) => rowAt(right).getTime() - rowAt(left).getTime()
  );
};

const heading = (
  id: string,
  label: string,
  note: string | null = null,
  tone: ListHeading["tone"] = "plain"
): ListHeading => ({ kind: "heading", id, label, note, tone });

const waitingItems = (rows: readonly ListRow[], now: Date) => {
  const overdue = rows.filter(
    (row) => row.kind === "thread" && isOverdue(row.thread, now)
  );
  const waiting = rows.filter((row) => !overdue.includes(row));
  return [
    ...(overdue.length > 0
      ? [
          heading(
            "heading:overdue",
            "Overdue",
            "Longer than they usually take",
            "attention"
          ),
          ...overdue,
        ]
      : []),
    ...(waiting.length > 0
      ? [heading("heading:waiting", "Waiting"), ...waiting]
      : []),
  ];
};

const dayItems = (rows: readonly ListRow[], now: Date, timeZone?: string) => {
  let previous: string | null = null;
  return rows.flatMap((row) => {
    const key = dayKey(rowAt(row), timeZone);
    const startsDay = key !== previous;
    previous = key;
    return startsDay
      ? [heading(`day:${key}`, dayLabel(rowAt(row), now, timeZone)), row]
      : [row];
  });
};

export const listItems = (
  view: MailView,
  rows: readonly ListRow[],
  now: Date,
  timeZone?: string
): readonly ListItem[] =>
  isWaitingView(view) ? waitingItems(rows, now) : dayItems(rows, now, timeZone);

const hasPills = (view: MailView) => isTabView(view) || isLabelView(view);

export const itemHeight =
  (view: MailView) =>
  (item: ListItem, index: number): number => {
    if (item.kind !== "heading") {
      return ROW_HEIGHT;
    }
    if (index > 0) {
      return HEADING_HEIGHT;
    }
    return hasPills(view) ? FIRST_HEADING_HEIGHT : FIRST_FOLDER_HEADING_HEIGHT;
  };

export const listLayout = (
  view: MailView,
  rows: readonly ListRow[],
  now: Date,
  timeZone?: string
) => {
  const items = listItems(view, rows, now, timeZone);
  const height = itemHeight(view);
  return {
    items,
    ids: items.map((item) => item.id),
    heights: items.map(height),
  };
};
