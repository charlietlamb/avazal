import type { SmartLabel, ThreadRow } from "@avazal/schema/mail/ai";
import { plural } from "@avazal/ui/lib/text/plural";
import { daysBetween } from "@avazal/ui/lib/time/time-label";
import { isOverdue } from "@/mail/list/list-items";
import { typicalReplySpan } from "@/mail/mail-time";
import { type MailView, matchView } from "@/mail/state/mail-view";

type ChipTone = "ai" | "waiting" | "attention" | "neutral";

export interface RowChip {
  readonly label: string;
  readonly tone: ChipTone;
}

const READY = new Set(["Ready"]);

const usually = (hours: number | null) => {
  if (hours === null) {
    return null;
  }
  const { unit, count } = typicalReplySpan(hours);
  return `Usually ${plural(count, unit)}`;
};

const draftsViewChip = (thread: ThreadRow): RowChip | null => {
  const draft = thread.draft;
  if (draft === undefined) {
    return null;
  }
  if (draft.status === "Stale") {
    return { label: "Out of date", tone: "neutral" };
  }
  return draft.gaps > 0
    ? { label: plural(draft.gaps, "gap"), tone: "attention" }
    : { label: "Ready", tone: "ai" };
};

const waitingViewChip = (thread: ThreadRow): RowChip | null => {
  if (thread.draft && READY.has(thread.draft.status)) {
    return { label: "Follow-up ready", tone: "ai" };
  }
  const label = usually(thread.waiting?.typicalReplyHours ?? null);
  return label === null ? null : { label, tone: "neutral" };
};

const listChip = (
  thread: ThreadRow,
  labels: readonly SmartLabel[],
  hidden: string | null,
  now: Date
): RowChip | null => {
  const draft = thread.draft;
  if (draft && READY.has(draft.status) && draft.gaps > 0) {
    return { label: plural(draft.gaps, "gap"), tone: "neutral" };
  }
  if (draft && READY.has(draft.status)) {
    return thread.waiting
      ? { label: "Follow-up ready", tone: "ai" }
      : { label: "Draft ready", tone: "ai" };
  }
  if (draft?.status === "Stale") {
    return { label: "Out of date", tone: "neutral" };
  }
  if (thread.waiting) {
    const days = Math.max(1, daysBetween(thread.waiting.since, now));
    return { label: `Waiting ${days}d`, tone: "waiting" };
  }
  const label = labels.find(
    (candidate) =>
      candidate.id !== hidden && thread.labels.includes(candidate.id)
  );
  return label ? { label: label.name, tone: "neutral" } : null;
};

export const rowChip = (
  thread: ThreadRow,
  view: MailView,
  labels: readonly SmartLabel[],
  now: Date
): RowChip | null =>
  matchView(view, {
    tab: (tab) =>
      tab === "waiting"
        ? waitingViewChip(thread)
        : listChip(thread, labels, null, now),
    label: (label) => listChip(thread, labels, label, now),
    folder: (folder) => (folder === "drafts" ? draftsViewChip(thread) : null),
    scheduled: () => null,
  });

const HOUR_MS = 3_600_000;
const DAY_HOURS = 24;

export const waitingElapsed = (thread: ThreadRow, now: Date) => {
  const since = thread.waiting?.since ?? thread.lastMessageAt;
  const hours = Math.floor((now.getTime() - since.getTime()) / HOUR_MS);
  if (hours < DAY_HOURS) {
    return plural(hours, "hour");
  }
  const days = daysBetween(since, now);
  return plural(days, "day");
};

export const waitingTone = (thread: ThreadRow, now: Date) =>
  isOverdue(thread, now) ? "attention" : "plain";
