import type { ComposeDraft, ThreadRow } from "@avazal/schema/mail-ai";
import type { ScheduledSend } from "@avazal/schema/outbox-api";
import type { MailTarget } from "@/mail/mail-navigation";
import { actionTarget } from "@/mail/thread-navigation";

export interface ListEntry {
  readonly id: string;
  readonly target: MailTarget;
  readonly thread: boolean;
}

export const listEntries = (
  threads: readonly ThreadRow[],
  drafts: readonly ComposeDraft[]
): readonly ListEntry[] => [
  ...drafts.map((draft) => ({
    id: draft.id,
    target: { compose: draft.id },
    thread: false,
  })),
  ...threads.map((thread) => ({
    id: thread.id,
    target: { thread: thread.id },
    thread: true,
  })),
];

export const scheduledEntries = (
  sends: readonly ScheduledSend[]
): readonly ListEntry[] =>
  sends.map((send) => ({
    id: send.id,
    target: { send: send.id },
    thread: false,
  }));

export const threadTarget = (
  entries: readonly ListEntry[],
  open: string | null,
  cursor: string | null
): string | null => {
  const id = actionTarget(open, entries, cursor);
  const entry = entries.find((candidate) => candidate.id === id);
  return id === open || entry?.thread ? id : null;
};
