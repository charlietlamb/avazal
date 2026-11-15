import type { ComposeDraft, ThreadRow } from "@avazal/schema/mail/ai";
import type { ScheduledSend } from "@avazal/schema/mail/api/outbox";
import { dayKey, dayLabel } from "@avazal/ui/lib/time/time-label";
import { isTabView, type MailView } from "@/mail/state/mail-view";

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
}

export type ListItem = ListRow | ListHeading;

const FIRST_HEADING_HEIGHT = 28;
const FIRST_FOLDER_HEADING_HEIGHT = 32;
const HEADING_HEIGHT = 40;
const ROW_HEIGHT = 36;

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

export const orderedRows = (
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
  return rows.toSorted(
    (left, right) => rowAt(right).getTime() - rowAt(left).getTime()
  );
};

export const listItems = (
  rows: readonly ListRow[],
  now: Date,
  timeZone?: string
): readonly ListItem[] => {
  let previous: string | null = null;
  return rows.flatMap((row) => {
    const key = dayKey(rowAt(row), timeZone);
    const startsDay = key !== previous;
    previous = key;
    return startsDay
      ? [
          {
            kind: "heading" as const,
            id: `day:${key}`,
            label: dayLabel(rowAt(row), now, timeZone),
          },
          row,
        ]
      : [row];
  });
};

export const itemHeight =
  (view: MailView) =>
  (item: ListItem, index: number): number => {
    if (item.kind !== "heading") {
      return ROW_HEIGHT;
    }
    if (index > 0) {
      return HEADING_HEIGHT;
    }
    return isTabView(view) ? FIRST_HEADING_HEIGHT : FIRST_FOLDER_HEADING_HEIGHT;
  };

export const listLayout = (
  view: MailView,
  rows: readonly ListRow[],
  now: Date,
  timeZone?: string
) => {
  const items = listItems(rows, now, timeZone);
  const height = itemHeight(view);
  return {
    items,
    ids: items.map((item) => item.id),
    heights: items.map(height),
  };
};
