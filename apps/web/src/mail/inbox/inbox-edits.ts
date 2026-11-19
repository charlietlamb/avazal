import type {
  ThreadAction,
  ThreadDetail,
  ThreadRow,
} from "@avazal/schema/mail/ai";
import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import { hasDraftToReview } from "@/mail/reader/reader-intro";

const less = (count: number) => Math.max(0, count - 1);
const more = (count: number) => count + 1;

type Shift = (count: number) => number;

const shiftUnread = (page: InboxPage, row: ThreadRow, shift: Shift) => ({
  unreadCounts: {
    ...page.unreadCounts,
    [row.tab]: shift(page.unreadCounts[row.tab]),
  },
  primaryUnread: row.primary ? shift(page.primaryUnread) : page.primaryUnread,
});

export const withoutThread = (page: InboxPage, row: ThreadRow): InboxPage => ({
  ...page,
  ...(row.unread ? shiftUnread(page, row, less) : {}),
  threads: page.threads.filter((thread) => thread.id !== row.id),
  counts: { ...page.counts, [row.tab]: less(page.counts[row.tab]) },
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
