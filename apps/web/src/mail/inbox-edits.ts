import type { InboxPage } from "@avazal/schema/mail";
import type {
  SmartLabelId,
  ThreadAction,
  ThreadDetail,
  ThreadRow,
} from "@avazal/schema/mail-ai";
import { hasDraftToReview } from "@/mail/reader-intro";

const less = (count: number) => Math.max(0, count - 1);
const more = (count: number) => count + 1;

type Shift = (count: number) => number;

const shiftLabels = (
  counts: Readonly<Record<SmartLabelId, number>>,
  row: ThreadRow,
  shift: Shift
): Record<SmartLabelId, number> =>
  Object.fromEntries(
    Object.entries(counts).map(([labelId, count]) => [
      labelId,
      row.labels.some((label) => label === labelId) ? shift(count) : count,
    ])
  );

const shiftUnread = (page: InboxPage, row: ThreadRow, shift: Shift) => ({
  unreadCounts: {
    ...page.unreadCounts,
    [row.tab]: shift(page.unreadCounts[row.tab]),
  },
  labelUnreadCounts: shiftLabels(page.labelUnreadCounts, row, shift),
});

export const findThreadRow = (
  pages: readonly (InboxPage | undefined)[],
  threadId: string
): ThreadRow | null =>
  pages
    .flatMap((page) => page?.threads ?? [])
    .find((thread) => thread.id === threadId) ?? null;

export const withoutThread = (page: InboxPage, row: ThreadRow): InboxPage => ({
  ...page,
  ...(row.unread ? shiftUnread(page, row, less) : {}),
  threads: page.threads.filter((thread) => thread.id !== row.id),
  counts: { ...page.counts, [row.tab]: less(page.counts[row.tab]) },
  labelCounts: shiftLabels(page.labelCounts, row, less),
  drafts: hasDraftToReview(row) ? less(page.drafts) : page.drafts,
});

const withUnread =
  (unread: boolean) =>
  (page: InboxPage, row: ThreadRow): InboxPage =>
    row.unread === unread
      ? page
      : {
          ...page,
          ...shiftUnread(page, row, unread ? more : less),
          threads: page.threads.map((thread) =>
            thread.id === row.id ? { ...thread, unread } : thread
          ),
        };

export const PAGE_EDITS: Record<
  ThreadAction,
  (page: InboxPage, row: ThreadRow) => InboxPage
> = {
  markRead: withUnread(false),
  markUnread: withUnread(true),
  archive: withoutThread,
  unarchive: (page) => page,
  notSpam: (page, row) => ({
    ...page,
    threads: page.threads.filter((thread) => thread.id !== row.id),
    rescue: less(page.rescue),
  }),
};

const UNREAD_AFTER: Partial<Record<ThreadAction, boolean>> = {
  markRead: false,
  markUnread: true,
};

export const detailAfter = (
  detail: ThreadDetail,
  action: ThreadAction
): ThreadDetail => {
  const unread = UNREAD_AFTER[action];
  return unread === undefined
    ? detail
    : { ...detail, thread: { ...detail.thread, unread } };
};

export const alreadyApplied = (action: ThreadAction, row: ThreadRow | null) =>
  row !== null && UNREAD_AFTER[action] === row.unread;
