import type { InboxPage } from "@avazal/schema/mail";
import type { ThreadRow } from "@avazal/schema/mail-ai";
import { hasDraftToReview } from "@/mail/reader-intro";

const less = (count: number) => Math.max(0, count - 1);

export const findThreadRow = (
  pages: readonly (InboxPage | undefined)[],
  threadId: string
): ThreadRow | null =>
  pages
    .flatMap((page) => page?.threads ?? [])
    .find((thread) => thread.id === threadId) ?? null;

export const withoutThread = (page: InboxPage, row: ThreadRow): InboxPage => ({
  ...page,
  threads: page.threads.filter((thread) => thread.id !== row.id),
  counts: { ...page.counts, [row.tab]: less(page.counts[row.tab]) },
  labelCounts: Object.fromEntries(
    Object.entries(page.labelCounts).map(([labelId, count]) => [
      labelId,
      row.labels.some((label) => label === labelId) ? less(count) : count,
    ])
  ),
  drafts: hasDraftToReview(row) ? less(page.drafts) : page.drafts,
});
