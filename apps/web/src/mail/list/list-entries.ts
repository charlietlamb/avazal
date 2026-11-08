import type { ListRow } from "@/mail/list/list-items";
import type { MailTarget } from "@/mail/state/mail-navigation";
import { actionTarget } from "@/mail/threads/thread-navigation";

export interface ListEntry {
  readonly id: string;
  readonly target: MailTarget;
  readonly thread: boolean;
}

const targetOf = (row: ListRow): MailTarget => {
  switch (row.kind) {
    case "thread":
      return { thread: row.id };
    case "draft":
      return { compose: row.draft.id };
    default:
      return { send: row.send.id };
  }
};

export const rowEntries = (rows: readonly ListRow[]): readonly ListEntry[] =>
  rows.map((row) => ({
    id: row.id,
    target: targetOf(row),
    thread: row.kind === "thread",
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
