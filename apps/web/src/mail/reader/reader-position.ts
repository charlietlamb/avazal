import type { ComposeDraft, ThreadRow } from "@avazal/schema/mail/ai";
import type { ScheduledSend } from "@avazal/schema/mail/api/outbox";
import { listItems, orderedRows } from "@/mail/list/list-items";
import { isScheduledView, type MailView } from "@/mail/state/mail-view";

export interface ReaderPosition {
  readonly index: number;
  readonly total: number;
}

export const readerPosition = ({
  drafts,
  id,
  now,
  sends,
  threads,
  view,
}: {
  readonly drafts: readonly ComposeDraft[];
  readonly id: string | null;
  readonly now: Date;
  readonly sends: readonly ScheduledSend[];
  readonly threads: readonly ThreadRow[];
  readonly view: MailView;
}): ReaderPosition | null => {
  const rows = isScheduledView(view)
    ? orderedRows(view, [], [], sends)
    : orderedRows(view, threads, drafts, []);
  const ids = listItems(view, rows, now).flatMap((item) =>
    item.kind === "heading" ? [] : [item.id]
  );
  const at = id === null ? -1 : ids.indexOf(id);
  return at === -1 ? null : { index: at + 1, total: ids.length };
};
