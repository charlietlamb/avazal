import type { SmartLabel, ThreadRow } from "@avazal/schema/mail-ai";
import { daysBetween } from "@avazal/ui/lib/time-label";
import { isOverdue } from "@/mail/list-items";
import { type MailView, matchView } from "@/mail/mail-view";

export type ChipTone = "ai" | "waiting" | "attention" | "neutral";

export interface RowChip {
  readonly label: string;
  readonly tone: ChipTone;
}

const READY = new Set(["Ready"]);

const DAY_HOURS = 24;

const gapLabel = (gaps: number) => (gaps === 1 ? "1 gap" : `${gaps} gaps`);

const HOURS_PER_DAY_ROUNDING = 20;

const usually = (hours: number | null) => {
  if (hours === null) {
    return null;
  }
  if (hours < HOURS_PER_DAY_ROUNDING) {
    const rounded = Math.max(1, Math.round(hours));
    return rounded === 1 ? "Usually 1 hour" : `Usually ${rounded} hours`;
  }
  const days = Math.max(1, Math.round(hours / DAY_HOURS));
  return days === 1 ? "Usually 1 day" : `Usually ${days} days`;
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
    ? { label: gapLabel(draft.gaps), tone: "attention" }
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
    return { label: gapLabel(draft.gaps), tone: "neutral" };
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

export const waitingElapsed = (thread: ThreadRow, now: Date) => {
  const since = thread.waiting?.since ?? thread.lastMessageAt;
  const hours = Math.floor((now.getTime() - since.getTime()) / HOUR_MS);
  if (hours < DAY_HOURS) {
    return hours === 1 ? "1 hour" : `${hours} hours`;
  }
  const days = daysBetween(since, now);
  return days === 1 ? "1 day" : `${days} days`;
};

export const waitingTone = (thread: ThreadRow, now: Date) =>
  isOverdue(thread, now) ? "attention" : "plain";
