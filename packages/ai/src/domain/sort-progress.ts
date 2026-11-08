import type { SortProgress } from "@avazal/schema/mail/api/inbox";
import { Duration } from "effect";

const SETTLE_AFTER_IMPORT = Duration.minutes(30);

export interface MailboxSortCounts {
  readonly backfillCompletedAt: Date | null;
  readonly sorted: number;
  readonly status: string;
  readonly total: number;
}

const recentlyImported = (completedAt: Date | null, now: Date) =>
  completedAt !== null &&
  now.getTime() - completedAt.getTime() <=
    Duration.toMillis(SETTLE_AFTER_IMPORT);

export const sortProgress = (
  counts: MailboxSortCounts,
  now: Date
): SortProgress | null => {
  const importing =
    counts.status === "Backfilling" ||
    (recentlyImported(counts.backfillCompletedAt, now) &&
      counts.sorted < counts.total);
  return importing ? { sorted: counts.sorted, total: counts.total } : null;
};
